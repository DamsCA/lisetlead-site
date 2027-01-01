'use client';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Auth } from '@supabase/auth-ui-react';
import { ThemeSupa } from '@supabase/auth-ui-shared';
import { FcGoogle } from 'react-icons/fc';
import { FaApple } from 'react-icons/fa';
import { IoArrowBack } from 'react-icons/io5';

import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/utils/supabase';
import { useEnv } from '@/context/EnvContext';
import { useTheme } from '@/hooks/useTheme';
import { useThemeStore } from '@/store/themeStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useTrafficLightStore } from '@/store/trafficLightStore';
import { getBaseUrl, isTauriAppPlatform } from '@/services/environment';
import { onOpenUrl } from '@tauri-apps/plugin-deep-link';
import { start, cancel, onUrl, onInvalidUrl } from '@fabianlars/tauri-plugin-oauth';
import { openUrl } from '@tauri-apps/plugin-opener';
import { invoke } from '@tauri-apps/api/core';
import { handleAuthCallback } from '@/helpers/auth';
import { getUserProfilePlan } from '@/utils/access';
import { openExternalUrl } from '@/utils/open';
import {
  AUTH_EMAILS_ENABLED,
  AUTH_OAUTH_PROVIDERS,
  GOOGLE_WEB_CLIENT_ID,
} from '@/services/features';
import { getAppleIdAuth, Scope } from './utils/appleIdAuth';
import { startGoogleSignIn, safeNext } from './utils/googleWeb';
import { startAppleSignIn } from './utils/appleWeb';
import { appliHote } from '@/utils/appliHote';
import { authWithCustomTab, authWithSafari } from './utils/nativeAuth';
import WindowButtons from '@/components/WindowButtons';

// Lis et Lead's colours for the sign-in form (its default was a mint green):
// the midnight blue of the logo, gold in the dark theme, rounded like the site.
const BRAND_AUTH = {
  default: {
    colors: {
      brand: '#101728',
      brandAccent: '#1d273f',
      brandButtonText: '#f3ecdd',
      inputBorderFocus: '#101728',
      inputBorderHover: '#10172866',
      anchorTextColor: '#101728b3',
      anchorTextHoverColor: '#101728',
    },
    radii: {
      borderRadiusButton: '9999px',
      buttonBorderRadius: '9999px',
      inputBorderRadius: '12px',
    },
    space: { buttonPadding: '12px 16px', inputPadding: '12px 16px' },
    fonts: {
      bodyFontFamily: 'inherit',
      buttonFontFamily: 'inherit',
      inputFontFamily: 'inherit',
      labelFontFamily: 'inherit',
    },
  },
  dark: {
    colors: {
      brand: '#e8c06a',
      brandAccent: '#f3d58f',
      brandButtonText: '#101728',
      inputBorderFocus: '#e8c06a',
      anchorTextColor: '#f3ecddb3',
      anchorTextHoverColor: '#f3ecdd',
    },
  },
};

type OAuthProvider = 'google' | 'apple' | 'azure' | 'github' | 'discord';

interface SingleInstancePayload {
  args: string[];
  cwd: string;
}

const WEB_AUTH_CALLBACK = `${getBaseUrl()}/auth/callback`;
// Where sign-in comes back to the phone app. Lis et Lead's app has used
// lisetlead://connexion since 25 Nov 2026, and Supabase allows that address.
const DEEPLINK_CALLBACK = process.env['NEXT_PUBLIC_DEEPLINK_CALLBACK'] || 'readest://auth-callback';
const USE_APPLE_SIGN_IN = process.env['NEXT_PUBLIC_USE_APPLE_SIGN_IN'] === 'true';
// On the web, Google sign-in goes through our own domain when the client ID is
// known (see utils/googleWeb.ts); Supabase's form keeps the other providers.
const GOOGLE_ON_OUR_DOMAIN = !!GOOGLE_WEB_CLIENT_ID && AUTH_OAUTH_PROVIDERS.includes('google');
// Apple goes through our own domain too (utils/appleWeb.ts), never through
// Supabase's form, which would need a client secret renewed every six months.
const APPLE_ON_OUR_DOMAIN = AUTH_OAUTH_PROVIDERS.includes('apple');
const WEB_FORM_PROVIDERS = AUTH_OAUTH_PROVIDERS.filter(
  (provider) =>
    !(provider === 'google' && GOOGLE_ON_OUR_DOMAIN) &&
    !(provider === 'apple' && APPLE_ON_OUR_DOMAIN),
);

export default function AuthPage() {
  const _ = useTranslation();
  const router = useRouter();
  const { login } = useAuth();
  const { envConfig, appService } = useEnv();
  const { isDarkMode, safeAreaInsets, isRoundedWindow } = useThemeStore();
  const { isTrafficLightVisible } = useTrafficLightStore();
  const { settings, setSettings, saveSettings } = useSettingsStore();
  const [port, setPort] = useState<number | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  // The welcome page's buttons open the sign-up form directly (?inscription=1).
  const [authView, setAuthView] = useState<'sign_in' | 'sign_up'>('sign_in');
  // Inside TikTok, Instagram or Facebook: Google asks for the address and the password
  // there, so its button gives way to the ⋯ gesture (utils/appliHote.ts, 29 Nov 2026).
  const [appli, setAppli] = useState<string | null>(null);
  const [iphone, setIphone] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('inscription')) setAuthView('sign_up');
    setAppli(appliHote());
    setIphone(/iPhone|iPad|iPod/i.test(navigator.userAgent));
  }, []);
  const isOAuthServerRunning = useRef(false);
  const useCustomeOAuth = useRef(false);

  const headerRef = useRef<HTMLDivElement>(null);

  useTheme({ systemUIVisible: false });

  const getTauriRedirectTo = (isOAuth: boolean) => {
    // For custom OAuth mode, use a local server to handle the OAuth callback
    // This is useful for development or some sandboxed environments like Flatpak
    // where custom URL schemes are not supported
    if (
      !useCustomeOAuth.current &&
      (process.env.NODE_ENV === 'production' || appService?.isMobileApp || USE_APPLE_SIGN_IN)
    ) {
      if (appService?.isMobileApp) {
        return isOAuth ? DEEPLINK_CALLBACK : WEB_AUTH_CALLBACK;
      }
      return DEEPLINK_CALLBACK;
    }
    // For development env on Desktop, use a custom OAuth callback server
    // it's possible to register a custom URL scheme for the app
    // but this is not supported by macOS, so we use a local server instead
    return `http://localhost:${port}`;
  };

  const getWebRedirectTo = () => {
    return process.env.NODE_ENV === 'production'
      ? WEB_AUTH_CALLBACK
      : `${window.location.origin}/auth/callback`;
  };

  const tauriSignInApple = async () => {
    if (!supabase) {
      throw new Error('No backend connected');
    }
    supabase.auth.signOut();
    const request = {
      scope: ['fullName', 'email'] as Scope[],
    };
    if (appService?.isIOSApp || USE_APPLE_SIGN_IN) {
      const appleAuthResponse = await getAppleIdAuth(request);
      if (appleAuthResponse.identityToken) {
        const { error } = await supabase.auth.signInWithIdToken({
          provider: 'apple',
          token: appleAuthResponse.identityToken,
        });
        if (error) {
          console.error('Authentication error:', error);
        }
      }
    } else {
      console.log('Sign in with Apple on this platform is not supported yet');
    }
  };

  const tauriSignIn = async (provider: OAuthProvider) => {
    if (!supabase) {
      throw new Error('No backend connected');
    }
    supabase.auth.signOut();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        skipBrowserRedirect: true,
        redirectTo: getTauriRedirectTo(true),
      },
    });

    if (error) {
      console.error('Authentication error:', error);
      return;
    }
    if (appService?.isIOSApp || appService?.isMacOSApp) {
      const res = await authWithSafari({ authUrl: data.url });
      if (res) handleOAuthUrl(res.redirectUrl);
    } else if (appService?.isAndroidApp) {
      const res = await authWithCustomTab({ authUrl: data.url });
      if (res) handleOAuthUrl(res.redirectUrl);
    } else {
      await openUrl(data.url);
    }
  };

  const handleOAuthUrl = async (url: string) => {
    console.log('Handle OAuth URL:', url);
    const hashMatch = url.match(/#(.*)/);
    if (hashMatch) {
      const hash = hashMatch[1];
      const params = new URLSearchParams(hash);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      const type = params.get('type');
      if (accessToken) {
        let next = params.get('next') ?? '/';
        const demandee = new URLSearchParams(window.location.search).get('redirect');
        if (demandee) next = safeNext(demandee);
        else if (getUserProfilePlan(accessToken) === 'free') next = '/user';
        handleAuthCallback({ accessToken, refreshToken, type, next, login, navigate: router.push });
        return;
      }
    }
    // PKCE: modern Supabase returns ?code=... in the query instead of tokens in
    // the # fragment. Exchange it for a session (this is what fixed Google
    // sign-in returning to a blank login screen).
    const codeMatch = url.match(/[?&]code=([^&]+)/);
    if (codeMatch && supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(
        decodeURIComponent(codeMatch[1]!),
      );
      if (error) {
        console.error('exchangeCodeForSession error', error);
        return;
      }
      const session = data?.session;
      if (session?.access_token) {
        handleAuthCallback({
          accessToken: session.access_token,
          refreshToken: session.refresh_token,
          type: 'oauth',
          next: safeNext(new URLSearchParams(window.location.search).get('redirect')),
          login,
          navigate: router.push,
        });
      }
    }
  };

  const startTauriOAuth = async () => {
    try {
      if (
        !useCustomeOAuth.current &&
        (process.env.NODE_ENV === 'production' || appService?.isMobileApp || USE_APPLE_SIGN_IN)
      ) {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const currentWindow = getCurrentWindow();
        currentWindow.listen('single-instance', ({ event, payload }) => {
          console.log('Received deep link:', event, payload);
          const { args } = payload as SingleInstancePayload;
          if (args?.[1]) {
            handleOAuthUrl(args[1]);
          }
        });
        await onOpenUrl((urls) => {
          urls.forEach((url) => {
            handleOAuthUrl(url);
          });
        });
      } else {
        const port = await start();
        setPort(port);
        console.log(`OAuth server started on port ${port}`);

        await onUrl(handleOAuthUrl);
        await onInvalidUrl((url) => {
          console.log('Received invalid OAuth URL:', url);
        });
      }
    } catch (error) {
      console.error('Error starting OAuth server:', error);
    }
  };

  const stopTauriOAuth = async () => {
    try {
      if (port) {
        await cancel(port);
        console.log('OAuth server stopped');
      }
    } catch (error) {
      console.error('Error stopping OAuth server:', error);
    }
  };

  const handleGoBack = () => {
    // Keep login false to avoid infinite loop to redirect to the login page
    settings.keepLogin = false;
    setSettings(settings);
    saveSettings(envConfig, settings);
    // Only a page of this site (audit of 2 Dec 2026: ?redirect= sent readers
    // anywhere).
    const redirectTo = new URLSearchParams(window.location.search).get('redirect');
    if (redirectTo) {
      router.push(safeNext(redirectTo));
    } else {
      router.back();
    }
  };

  const getAuthLocalization = () => {
    return {
      variables: {
        sign_in: {
          email_label: _('Email address'),
          password_label: _('Your Password'),
          email_input_placeholder: _('Your email address'),
          password_input_placeholder: _('Your password'),
          button_label: _('Sign in'),
          loading_button_label: _('Signing in...'),
          social_provider_text: _('Sign in with {{provider}}'),
          link_text: _('Already have an account? Sign in'),
        },
        sign_up: {
          email_label: _('Email address'),
          password_label: _('Create a Password'),
          email_input_placeholder: _('Your email address'),
          password_input_placeholder: _('Your password'),
          button_label: _('Sign up'),
          loading_button_label: _('Signing up...'),
          social_provider_text: _('Sign in with {{provider}}'),
          link_text: _("Don't have an account? Sign up"),
          confirmation_text: _('Check your email for the confirmation link'),
        },
        magic_link: {
          email_input_label: _('Email address'),
          email_input_placeholder: _('Your email address'),
          button_label: _('Sign in'),
          loading_button_label: _('Signing in ...'),
          link_text: _('Send a magic link email'),
          confirmation_text: _('Check your email for the magic link'),
        },
        forgotten_password: {
          email_label: _('Email address'),
          password_label: _('Your Password'),
          email_input_placeholder: _('Your email address'),
          button_label: _('Send reset password instructions'),
          loading_button_label: _('Sending reset instructions ...'),
          // No e-mail sender yet: an empty label hides the link instead of
          // leading to an e-mail that cannot be sent (see AUTH_EMAILS_ENABLED).
          link_text: AUTH_EMAILS_ENABLED ? _('Forgot your password?') : '',
          confirmation_text: _('Check your email for the password reset link'),
        },
        verify_otp: {
          email_input_label: _('Email address'),
          email_input_placeholder: _('Your email address'),
          phone_input_label: _('Phone number'),
          phone_input_placeholder: _('Your phone number'),
          token_input_label: _('Token'),
          token_input_placeholder: _('Your OTP token'),
          button_label: _('Verify token'),
          loading_button_label: _('Signing in ...'),
        },
      },
    };
  };

  useEffect(() => {
    if (!isTauriAppPlatform()) return;
    if (isOAuthServerRunning.current) return;
    isOAuthServerRunning.current = true;

    invoke('get_environment_variable', { name: 'USE_CUSTOM_OAUTH' }).then((value) => {
      if (value === 'true') {
        useCustomeOAuth.current = true;
      }
    });

    startTauriOAuth();
    return () => {
      isOAuthServerRunning.current = false;
      stopTauriOAuth();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token && session.user) {
        login(session.access_token, session.user);
        const redirectTo = new URLSearchParams(window.location.search).get('redirect');
        const lastRedirectAtKey = 'lastRedirectAt';
        const lastRedirectAt = parseInt(localStorage.getItem(lastRedirectAtKey) || '0', 10);
        const now = Date.now();
        localStorage.setItem(lastRedirectAtKey, now.toString());
        if (now - lastRedirectAt > 3000) {
          router.push(safeNext(redirectTo));
        }
      }
    });

    return () => {
      subscription?.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return null;
  }

  // The page a new reader sees first: the app's own face, not the sign-in module's
  // default look (23 Nov 2026). The store apps have the same one since 23 Dec 2026.
  const surTelephone = isTauriAppPlatform();
  const suite = new URLSearchParams(window.location.search).get('redirect');
  const pourLeMois = suite === '/mois';
  // The month's screens are night blue in every theme: this one, in their middle, too.
  const nuit = surTelephone && pourLeMois;
  const enTete = (
    <div className='mb-8 flex flex-col items-center text-center'>
      <img src='/icon.png?v=2' alt='' width={64} height={64} className='mb-4 rounded-2xl' />
      <h1 className='font-display text-base-content text-2xl font-extrabold tracking-[-0.02em]'>
        Lis et Lead
      </h1>
      <p className='text-base-content/70 mt-2 text-sm leading-relaxed'>
        {authView === 'sign_in'
          ? _('Connectez-vous pour retrouver vos livres sur tous vos appareils.')
          : pourLeMois
            ? 'Créez votre compte gratuit : vos séances y sont gardées, et vous les retrouvez sur tous vos appareils.'
            : suite === '/defi'
              ? 'Créez votre compte gratuit pour participer au défi. Vos trois livres offerts vous attendent aussi.'
              : _('Créez votre compte gratuit : vos trois livres offerts vous attendent.')}
      </p>
    </div>
  );
  const boutonGoogle = (surClic: () => void) => (
    <button
      type='button'
      onClick={surClic}
      className={clsx(
        'flex w-full items-center justify-center gap-2 rounded-full border px-4 py-3',
        'text-sm font-medium shadow-sm transition',
        nuit
          ? 'border-transparent bg-white text-[#101728]'
          : 'bg-base-100 border-base-300 hover:bg-base-200 text-base-content',
      )}
    >
      <FcGoogle className='h-5 w-5' />
      <span>
        {authView === 'sign_up'
          ? 'Continuer avec Google'
          : _('Sign in with {{provider}}', { provider: 'Google' })}
      </span>
    </button>
  );
  const boutonApple = (surClic: () => void) => (
    <button
      type='button'
      onClick={surClic}
      className={clsx(
        'mt-3 flex w-full items-center justify-center gap-2 rounded-full px-4 py-3',
        'bg-black text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800',
      )}
    >
      <FaApple className='h-5 w-5' />
      <span>
        {authView === 'sign_up'
          ? 'Continuer avec Apple'
          : _('Sign in with {{provider}}', { provider: 'Apple' })}
      </span>
    </button>
  );
  const ou = <div className='divider text-base-content/60 my-4 text-xs'>{_('or')}</div>;
  // The form's own « Connectez-vous » / « Inscrivez-vous » links switch its view
  // inside the module: the headline above follows them (audit of 30 Nov 2026:
  // /auth?inscription=1 kept « Créez votre compte » on sign-in).
  const formulaire = (redirectTo: string, providers: typeof WEB_FORM_PROVIDERS) => (
    <div
      onClickCapture={(e) => {
        const lien = (e.target as Element | null)?.closest?.('a[href^="#auth-"]');
        const vers = lien?.getAttribute('href');
        if (vers === '#auth-sign-in') setAuthView('sign_in');
        else if (vers === '#auth-sign-up') setAuthView('sign_up');
      }}
    >
      <Auth
        key={authView}
        view={authView}
        supabaseClient={supabase}
        appearance={{ theme: ThemeSupa, variables: BRAND_AUTH }}
        theme={isDarkMode || nuit ? 'dark' : 'light'}
        // E-mails serve the forgotten password only (22 Nov 2026): sign-in stays
        // Google or e-mail + password, without a one-time link.
        magicLink={false}
        providers={providers}
        redirectTo={redirectTo}
        localization={getAuthLocalization()}
      />
    </div>
  );
  // From the phone's browser, the reader comes straight back to this page of the app.
  const pageLegale = (page: 'cgu' | 'confidentialite', texte: string) =>
    surTelephone ? (
      <button
        type='button'
        onClick={() => openExternalUrl(`https://lisetlead.com/${page}`)}
        className='underline'
      >
        {texte}
      </button>
    ) : (
      <a href={`/${page}`} className='underline'>
        {texte}
      </a>
    );
  const mentions = (
    <p className='text-base-content/70 mt-6 text-center text-xs leading-relaxed'>
      {_('By creating an account, you accept our')} {pageLegale('cgu', _('terms of use'))}{' '}
      {_('and confirm that you have read our')} {pageLegale('confidentialite', _('privacy policy'))}
      .
    </p>
  );
  // Apple's own window exists on an iPhone only. Elsewhere it would go through
  // Supabase, which answers « missing OAuth secret » (checked on 23 Dec 2026).
  const appleDansLAppli = appService?.isIOSApp || USE_APPLE_SIGN_IN;

  // For tauri app development, use a custom OAuth server to handle the OAuth callback
  // For tauri app production, use deeplink to handle the OAuth callback
  // For web app, use the built-in OAuth callback page /auth/callback
  return surTelephone ? (
    <div
      data-theme={nuit ? 'default-dark' : undefined}
      className={clsx(
        'full-height inset-0 flex select-none flex-col items-center overflow-hidden',
        nuit
          ? 'bg-[#0b1120] bg-[radial-gradient(120%_62%_at_50%_-8%,#2a3a6b_0%,#152040_46%,#0b1120_100%)]'
          : 'bg-base-100',
        appService?.hasRoundedWindow && isRoundedWindow && 'window-border rounded-window',
      )}
    >
      <div
        className={clsx('flex h-full w-full flex-col items-center overflow-y-auto')}
        style={{
          paddingTop: `${safeAreaInsets?.top || 0}px`,
          paddingBottom: `${safeAreaInsets?.bottom || 0}px`,
        }}
      >
        <div
          ref={headerRef}
          className={clsx(
            'fixed z-10 flex w-full items-center justify-between py-2 pe-6 ps-4',
            appService?.hasTrafficLight && 'pt-11',
          )}
        >
          <button
            aria-label={_('Go Back')}
            onClick={handleGoBack}
            className={clsx('btn btn-ghost h-12 min-h-12 w-12 p-0 sm:h-8 sm:min-h-8 sm:w-8')}
          >
            <IoArrowBack className='text-base-content' />
          </button>

          {appService?.hasWindowBar && (
            <WindowButtons
              headerRef={headerRef}
              showMinimize={!isTrafficLightVisible}
              showMaximize={!isTrafficLightVisible}
              showClose={!isTrafficLightVisible}
              onClose={handleGoBack}
            />
          )}
        </div>
        <div
          className={clsx('w-full px-8 pb-8', appService?.hasTrafficLight ? 'mt-24' : 'mt-16')}
          style={{ maxWidth: '420px' }}
        >
          {enTete}
          {boutonGoogle(() => void tauriSignIn('google'))}
          {appleDansLAppli && boutonApple(() => void tauriSignInApple())}
          {ou}
          {formulaire(getTauriRedirectTo(false), [])}
          {mentions}
        </div>
      </div>
    </div>
  ) : (
    <div style={{ maxWidth: '420px', margin: 'auto', padding: '2rem', paddingTop: '4rem' }}>
      <button
        onClick={handleGoBack}
        className='btn btn-ghost fixed left-6 top-6 h-8 min-h-8 w-8 p-0'
      >
        <IoArrowBack className='text-base-content' />
      </button>
      {enTete}
      {appli && (
        <div className='mb-5 rounded-2xl border border-[#e8c06a] bg-[#e8c06a]/15 px-4 py-3 text-left text-sm leading-relaxed text-base-content'>
          <p className='font-semibold'>Vous êtes dans {appli}.</p>
          <p className='mt-1'>
            Pour vous inscrire en un geste avec Google : touchez <b>⋯</b> en haut à droite, puis{' '}
            <b>« Ouvrir dans le navigateur »</b>. Ou créez votre compte ici, avec votre e-mail.
          </p>
        </div>
      )}
      {GOOGLE_ON_OUR_DOMAIN && !appli && (
        <>
          {boutonGoogle(
            () =>
              void startGoogleSignIn(new URLSearchParams(window.location.search).get('redirect')),
          )}
          {!APPLE_ON_OUR_DOMAIN && ou}
        </>
      )}
      {APPLE_ON_OUR_DOMAIN && (!appli || iphone) && (
        <>
          {boutonApple(
            () =>
              void startAppleSignIn(new URLSearchParams(window.location.search).get('redirect')),
          )}
          {ou}
        </>
      )}
      {formulaire(getWebRedirectTo(), WEB_FORM_PROVIDERS)}
      {mentions}
    </div>
  );
}
