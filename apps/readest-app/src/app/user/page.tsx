'use client';

import clsx from 'clsx';
import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEnv } from '@/context/EnvContext';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { useThemeStore } from '@/store/themeStore';
import { useMoisGagne } from '@/hooks/useMoisGagne';
import { useQuotaStats } from '@/hooks/useQuotaStats';
import { useTranslation } from '@/hooks/useTranslation';
import { useUserActions } from '@/hooks/useUserActions';
import { useAvailablePlans } from '@/hooks/useAvailablePlans';
import type { PlanType } from '@/types/quota';
import { navigateToLibrary } from '@/utils/nav';
import { eventDispatcher } from '@/utils/event';
import { mesurer } from '@/utils/mesure';
import { enDate } from '@/libs/ouiread/defi';
import { PLUS_OUVERT } from '@/utils/offrePlus';
import { formatPrix } from '@/utils/prix';
import { isTauriAppPlatform } from '@/services/environment';
import { getPlanDetails } from './utils/plan';
import { Toast } from '@/components/Toast';
import {
  type Achat,
  acheterPlus,
  BOUTIQUE_MUETTE,
  gererAbonnement,
  REFUS,
  restaurerPlus,
  STORE_APP,
} from '@/libs/payment/iap/boutiqueAppli';
import {
  createStripeCheckoutSession,
  redirectToStripeCheckout,
  createStripePortalSession,
  redirectToStripePortal,
  handleStripeCheckoutError,
  getSubscriptionSuccessUrl as getStripeSubscriptionSuccessUrl,
  type StripeAvailablePlan,
} from '@/libs/payment/stripe/client';
import LegalLinks from '@/components/LegalLinks';
import Spinner from '@/components/Spinner';
import ProfileHeader from './components/Header';
import UserInfo from './components/UserInfo';
import UsageStats from './components/UsageStats';
import PlansComparison from './components/PlansComparison';
import { PAYMENTS_ENABLED } from '@/services/features';
import AccountActions from './components/AccountActions';
import PublicProfile from './components/PublicProfile';
import NotificationsSection from './components/NotificationsSection';
import StorageManager from './components/StorageManager';
import SharedLinksSection from './components/SharedLinksSection';
import { SyncPassphraseSection } from './components/SyncPassphraseSection';
import { SyncCategoriesSection } from './components/SyncCategoriesSection';
import Checkout from './components/Checkout';

type CheckoutState = {
  clientSecret: string;
  sessionId: string;
  planName: string;
};

const ProfilePage = () => {
  const _ = useTranslation();
  const router = useRouter();
  const { appService } = useEnv();
  const { token, user, refresh } = useAuth();
  const { safeAreaInsets, isRoundedWindow } = useThemeStore();

  const [loading, setLoading] = useState(false);
  const [showEmbeddedCheckout, setShowEmbeddedCheckout] = useState(false);
  const [showStorageManager, setShowStorageManager] = useState(false);
  const [showSharedLinksManager, setShowSharedLinksManager] = useState(false);
  const searchParams = useSearchParams();
  const [showSyncManager, setShowSyncManager] = useState(
    () => searchParams?.get('section') === 'sync',
  );
  const [publicProfile, setPublicProfile] = useState<{
    pseudo: string | null;
    avatarUrl: string | null;
  }>({ pseudo: null, avatarUrl: null });
  const [checkoutState, setCheckoutState] = useState<CheckoutState>({
    clientSecret: '',
    sessionId: '',
    planName: '',
  });

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;

    const isAuthenticated = user && token && appService;
    if (isAuthenticated) return;

    const timer = setTimeout(() => {
      router.push('/auth?redirect=/library');
    }, 1000);

    return () => clearTimeout(timer);
  }, [mounted, user, token, appService, router]);

  useTheme({ systemUIVisible: false });

  const { quotas, userProfilePlan = 'free' } = useQuotaStats();
  // Won at the reading challenge: no subscription to manage, it ends by itself.
  const finDuMois = useMoisGagne(token, userProfilePlan === 'plus');
  const { handleLogout, handleResetPassword, handleUpdateEmail, handleConfirmDelete } =
    useUserActions();

  const { availablePlans, iapAvailable } = useAvailablePlans({
    hasIAP: appService?.hasIAP || false,
    onError: useCallback(
      (message: string) => {
        eventDispatcher.dispatch('toast', {
          type: 'info',
          message: _(message),
        });
      },
      [_],
    ),
  });

  const handleGoBack = () => {
    if (showEmbeddedCheckout) {
      setShowEmbeddedCheckout(false);
    } else if (showStorageManager) {
      setShowStorageManager(false);
      refresh();
    } else if (showSharedLinksManager) {
      setShowSharedLinksManager(false);
    } else if (showSyncManager) {
      setShowSyncManager(false);
    } else {
      navigateToLibrary(router);
    }
  };

  const handleStripeSubscribe = async (productId?: string, planType: PlanType = 'subscription') => {
    if (!productId) return;

    setLoading(true);
    try {
      const { sessionId, clientSecret, url } = await createStripeCheckoutSession(
        productId,
        planType,
      );

      const foundPlan = availablePlans.find((plan) => plan.productId === productId);

      if (!foundPlan) {
        throw new Error(`Plan not found for product ID: ${productId}`);
      }

      const selectedPlan = foundPlan as StripeAvailablePlan;
      const planName = selectedPlan.product?.name || selectedPlan.productName;

      const isEmbeddedCheckout = isTauriAppPlatform();
      if (isEmbeddedCheckout && sessionId && clientSecret) {
        setShowEmbeddedCheckout(true);
        setCheckoutState({
          planName,
          clientSecret,
          sessionId,
        });
      } else {
        await redirectToStripeCheckout(url);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      handleStripeCheckoutError(errorMessage);
      eventDispatcher.dispatch('toast', {
        type: 'info',
        message: _('Failed to create checkout session'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCheckoutSuccess = useCallback(
    (sessionId: string) => {
      setShowEmbeddedCheckout(false);
      router.push(getStripeSubscriptionSuccessUrl(sessionId));
    },
    [router],
  );

  /** In the store apps, as the Plus window does it (components/OffrePlus). */
  const enBoutique = async (faire: () => Promise<Achat>) => {
    setLoading(true);
    const achat = await faire().catch(() => null);
    if (achat?.ok) {
      mesurer('achat_reussi');
      // Free days: the Plus window notes their end, says it, and offers to announce it.
      const essai = achat.essai !== undefined;
      if (essai) window.dispatchEvent(new CustomEvent(PLUS_OUVERT, { detail: achat }));
      // The new plan is in the next sign-in token.
      await refresh();
      if (!essai) {
        eventDispatcher.dispatch('toast', {
          type: 'success',
          timeout: 6000,
          message:
            'Lis et Lead Plus est ouvert : toute la bibliothèque, la traduction IA et les voix premium.',
        });
      }
    } else if (achat?.raison !== 'ferme') {
      eventDispatcher.dispatch('toast', {
        type: 'info',
        timeout: 8000,
        message: achat ? REFUS[achat.raison] : BOUTIQUE_MUETTE,
      });
    }
    setLoading(false);
  };

  const handleIAPSubscribe = async (productId?: string) => {
    if (!productId) return;
    mesurer('achat_commence');
    const plan = availablePlans.find((p) => p.productId === productId);
    const apres = plan?.trialDays
      ? `${formatPrix(plan.price, plan.currency)} par ${plan.interval === 'year' ? 'an' : 'mois'}`
      : undefined;
    await enBoutique(() => acheterPlus(productId, apres, plan?.trialDays));
  };

  const handleIAPRestorePurchase = () => enBoutique(() => restaurerPlus());

  const handleManageSubscription = async () => {
    setLoading(true);
    // Bought in a store, it is stopped there: its own page, in one tap.
    if (STORE_APP) {
      await gererAbonnement();
      setLoading(false);
      return;
    }
    try {
      const url = await createStripePortalSession();
      await redirectToStripePortal(url);
    } catch (error) {
      console.error('Error creating portal session:', error);
      eventDispatcher.dispatch('toast', {
        type: 'info',
        message: _('Failed to manage subscription.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteWithMessage = () => {
    handleConfirmDelete(_('Failed to delete user. Please try again later.'));
  };

  const handleManageStorage = () => {
    setShowStorageManager(true);
  };

  const handleManageSharedLinks = () => {
    setShowSharedLinksManager(true);
  };
  const handleManageSync = () => {
    setShowSyncManager(true);
  };

  if (!mounted) {
    return null;
  }

  if (!user || !token || !appService) {
    return (
      <div className='mx-auto max-w-4xl px-4 py-8'>
        <div className='overflow-hidden rounded-lg shadow-md'>
          <div className='flex min-h-[300px] items-center justify-center p-6'>
            <div className='text-base-content animate-pulse'>{_('Loading profile...')}</div>
          </div>
        </div>
      </div>
    );
  }

  // The public profile (pseudo + avatar) comes first when the reader has set
  // it; otherwise the Google name and picture, or the start of the e-mail.
  const avatarUrl =
    publicProfile.avatarUrl ||
    user?.user_metadata?.['picture'] ||
    user?.user_metadata?.['avatar_url'];
  const userFullName =
    publicProfile.pseudo ||
    user?.user_metadata?.['full_name'] ||
    (user?.email ? user.email.split('@')[0] : '-');
  const userEmail = user?.email || '';
  const userPlanDetails =
    getPlanDetails(userProfilePlan, availablePlans) || getPlanDetails('free', availablePlans);

  return (
    <div
      className={clsx(
        'bg-base-100 full-height inset-0 select-none overflow-hidden',
        appService?.hasRoundedWindow && isRoundedWindow && 'window-border rounded-window',
      )}
    >
      <div
        className={clsx('flex h-full w-full flex-col items-center overflow-y-auto')}
        style={{
          paddingTop: `${safeAreaInsets?.top || 0}px`,
        }}
      >
        <ProfileHeader onGoBack={handleGoBack} />
        <div className='w-full min-w-60 max-w-4xl py-10'>
          {loading && (
            <div className='fixed inset-0 z-50 flex items-center justify-center'>
              <Spinner loading className='text-gray-900' />
            </div>
          )}
          {showEmbeddedCheckout ? (
            <div className='bg-base-100 rounded-lg p-4'>
              <Checkout
                clientSecret={checkoutState.clientSecret}
                sessionId={checkoutState.sessionId}
                planName={checkoutState.planName}
                onSuccess={handleCheckoutSuccess}
              />
            </div>
          ) : (
            <div className='sm:bg-base-200 overflow-hidden rounded-lg sm:p-6 sm:shadow-md'>
              <div className='flex flex-col gap-y-8'>
                <div className='flex flex-col gap-y-8 px-6'>
                  <UserInfo
                    avatarUrl={avatarUrl}
                    userFullName={userFullName}
                    userEmail={userEmail}
                    planDetails={userPlanDetails}
                    planNote={
                      finDuMois
                        ? `Mois gagné au défi lecture, ouvert jusqu’au ${enDate(finDuMois).replace(' ', '\u00a0')}. Il s’arrête tout seul.`
                        : undefined
                    }
                  />

                  {!showStorageManager && !showSharedLinksManager && !showSyncManager && (
                    <>
                      {user?.id && <PublicProfile userId={user.id} onChange={setPublicProfile} />}
                      <UsageStats quotas={quotas} />
                      <NotificationsSection />
                    </>
                  )}
                </div>

                {showStorageManager ? (
                  <div className='flex flex-col gap-y-8 px-6'>
                    <StorageManager />
                  </div>
                ) : showSharedLinksManager ? (
                  <div className='flex flex-col gap-y-8 px-6'>
                    <SharedLinksSection />
                  </div>
                ) : showSyncManager ? (
                  <div className='flex flex-col gap-y-8 px-6'>
                    <SyncCategoriesSection />
                    <SyncPassphraseSection />
                  </div>
                ) : (
                  <>
                    {PAYMENTS_ENABLED && (
                      <div className='flex flex-col gap-y-8 sm:px-6'>
                        <PlansComparison
                          availablePlans={availablePlans}
                          userPlan={userProfilePlan}
                          onSubscribe={
                            appService.hasIAP && iapAvailable
                              ? handleIAPSubscribe
                              : handleStripeSubscribe
                          }
                        />
                      </div>
                    )}
                    <div className='flex flex-col gap-y-8 px-6'>
                      <AccountActions
                        userPlan={userProfilePlan}
                        iapAvailable={iapAvailable}
                        onLogout={handleLogout}
                        onResetPassword={handleResetPassword}
                        onUpdateEmail={handleUpdateEmail}
                        onConfirmDelete={handleDeleteWithMessage}
                        onRestorePurchase={handleIAPRestorePurchase}
                        onManageSubscription={finDuMois ? undefined : handleManageSubscription}
                        onManageStorage={handleManageStorage}
                        onManageSharedLinks={handleManageSharedLinks}
                        onManageSync={handleManageSync}
                      />
                    </div>
                  </>
                )}

                <LegalLinks />
              </div>
            </div>
          )}
        </div>
        <Toast />
      </div>
    </div>
  );
};

export default ProfilePage;
