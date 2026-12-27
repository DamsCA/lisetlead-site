import * as React from 'react';
import { READEST_CLOUD_ENABLED } from '@/services/features';
import clsx from 'clsx';
import { PiBooks } from 'react-icons/pi';

import { useEnv } from '@/context/EnvContext';
import { useAuth } from '@/context/AuthContext';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppRouter } from '@/hooks/useAppRouter';
import { navigateToLogin } from '@/utils/nav';
import { LIBRARY_TAB_BAR_HEIGHT } from './LibraryTabBar';
import { CarteMois } from './moisEnTete';

interface LibraryEmptyStateProps {
  onImport: () => void;
}

const LibraryEmptyState: React.FC<LibraryEmptyStateProps> = ({ onImport }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { user } = useAuth();
  const router = useAppRouter();
  const { safeAreaInsets } = useThemeStore();
  const isMobile = appService?.isMobile ?? false;

  // The phone's bottom bar floats over the page: without its room, « Import Books »
  // is under it. Tighter on a phone too, so that a small screen shows the button.
  return (
    <div
      className='hero-content text-neutral-content text-center'
      style={
        isMobile
          ? { paddingBottom: LIBRARY_TAB_BAR_HEIGHT + (safeAreaInsets?.bottom ?? 0) }
          : undefined
      }
    >
      <div className='flex max-w-md flex-col items-center'>
        {CarteMois && (
          <div className='mb-8 w-full sm:mb-12'>
            <CarteMois />
          </div>
        )}
        <PiBooks aria-hidden className='text-base-content/60 mb-5 size-12 sm:mb-10 sm:size-16' />
        <h1 className='mb-3 text-balance text-3xl font-semibold leading-tight tracking-tight sm:mb-5 sm:text-4xl'>
          {_('Start your library')}
        </h1>
        <p className='text-base-content/70 mb-8 text-pretty text-base leading-relaxed sm:mb-12'>
          {isMobile
            ? _('Pick a book from your device to add it to your library.')
            : _('Drop a book anywhere on this window, or pick one from your computer.')}
        </p>
        <div className='flex w-full max-w-xs flex-col gap-3'>
          <button
            type='button'
            className='btn btn-primary h-11 min-h-11 rounded-lg'
            onClick={onImport}
          >
            {_('Import Books')}
          </button>
          {/* TODO: add a 'Browse free catalogs' secondary action that opens the
              OPDS dialog (handleShowOPDSDialog) once we settle on placement. */}
          {READEST_CLOUD_ENABLED && !user && (
            <button
              type='button'
              className={clsx(
                'text-base-content/70 hover:text-base-content mt-1 py-2 text-sm font-medium',
                'underline underline-offset-4',
                'focus-visible:text-base-content focus-visible:outline-none',
              )}
              onClick={() => navigateToLogin(router)}
            >
              {_('Sign in to sync your library')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default LibraryEmptyState;
