import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { checkForAppUpdates } from '@/helpers/updater';
import { parseWebViewInfo } from '@/utils/ua';
import { getAppVersion } from '@/utils/version';
import { dateDesEcrans, etatDesEcrans } from '@/utils/ecrans';
import { APP_DISPLAY_NAME, getModifiedOn } from '@/services/constants';
import Dialog from './Dialog';
import Link from './Link';

export const setAboutDialogVisible = (visible: boolean) => {
  const dialog = document.getElementById('about_window');
  if (dialog) {
    const event = new CustomEvent('setDialogVisibility', {
      detail: { visible },
    });
    dialog.dispatchEvent(event);
  }
};

type UpdateStatus = 'checking' | 'updating' | 'updated' | 'error';

export const AboutWindow = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { settings } = useSettingsStore();
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [browserInfo, setBrowserInfo] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [ecrans, setEcrans] = useState('');

  // The store apps: the version of the app itself, and the day of the screens it shows,
  // which are renewed without the stores.
  useEffect(() => {
    if (!isOpen) return;
    void etatDesEcrans().then(async (etat) => {
      if (!etat) return;
      const { getVersion } = await import('@tauri-apps/api/app');
      setEcrans(`Appli ${await getVersion()} · écrans du ${dateDesEcrans(etat.version)}`);
    });
  }, [isOpen]);

  useEffect(() => {
    setBrowserInfo(parseWebViewInfo(appService));

    const handleCustomEvent = (event: CustomEvent) => {
      setIsOpen(event.detail.visible);
    };

    const el = document.getElementById('about_window');
    if (el) {
      el.addEventListener('setDialogVisibility', handleCustomEvent as EventListener);
    }

    return () => {
      if (el) {
        el.removeEventListener('setDialogVisibility', handleCustomEvent as EventListener);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCheckUpdate = async () => {
    setUpdateStatus('checking');
    try {
      const hasUpdate = await checkForAppUpdates(_, false, settings.updateChannel);
      if (hasUpdate) {
        handleClose();
      } else {
        setUpdateStatus('updated');
      }
    } catch (error) {
      console.info('Error checking for updates:', error);
      setUpdateStatus('error');
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    setUpdateStatus(null);
  };

  return (
    <Dialog
      id='about_window'
      isOpen={isOpen}
      title={_('About {{name}}', { name: APP_DISPLAY_NAME })}
      onClose={handleClose}
      boxClassName='sm:!w-[480px] sm:!max-w-screen-sm sm:h-auto'
    >
      {isOpen && (
        <div className='about-content flex flex-col items-center justify-center gap-4 pb-10 sm:pb-0'>
          <div className='flex flex-1 flex-col items-center justify-end gap-2 px-8 py-2'>
            <div className='mb-2 mt-6'>
              <Image
                src='/icon.png'
                alt='Lis et Lead'
                className='h-20 w-20 rounded-2xl'
                width={64}
                height={64}
              />
            </div>
            <div className='flex select-text flex-col items-center'>
              <h2 className='font-display mb-2 text-2xl font-extrabold'>{APP_DISPLAY_NAME}</h2>
              <p className='text-neutral-content text-center text-sm'>
                {_('Version {{version}}', { version: getAppVersion() })} {`(${browserInfo})`}
              </p>
              {ecrans && <p className='text-neutral-content mt-1 text-center text-sm'>{ecrans}</p>}
            </div>
            <div className='my-1 h-5'>
              {/* Store builds are updated by the store: no update check of their own. */}
              {!updateStatus && appService?.hasUpdater && (
                <button
                  className='btn btn-sm btn-primary cursor-pointer p-1 text-xs'
                  onClick={handleCheckUpdate}
                >
                  {_('Check Update')}
                </button>
              )}
              {updateStatus === 'updated' && (
                <p className='text-neutral-content mt-2 text-xs'>
                  {_('Already the latest version')}
                </p>
              )}
              {updateStatus === 'checking' && (
                <p className='text-neutral-content mt-2 text-xs'>{_('Checking for updates...')}</p>
              )}
              {updateStatus === 'error' && (
                <p className='text-error mt-2 text-xs'>{_('Error checking for updates')}</p>
              )}
            </div>
          </div>

          <hr aria-hidden='true' className='border-base-300 my-12 w-full sm:my-4' />

          <div
            className='flex flex-1 flex-col items-center justify-start gap-2 px-4 text-center'
            dir='ltr'
          >
            <p className='text-base-content text-sm font-semibold'>
              {_('{{name}} is free software, modified on {{date}}.', {
                name: APP_DISPLAY_NAME,
                date: new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(
                  new Date(getModifiedOn()),
                ),
              })}
            </p>
            <p className='text-neutral-content text-sm'>
              Code d’origine © Bilingify LLC, sous licence GNU AGPL v3.0.
            </p>

            <p className='text-neutral-content text-xs'>
              Ce logiciel est distribué sous la licence{' '}
              <Link
                href='https://www.gnu.org/licenses/agpl-3.0.html'
                className='text-blue-500 underline'
              >
                GNU Affero General Public License v3.0
              </Link>
              . Vous êtes libre de l’utiliser, de le modifier et de le redistribuer selon les termes
              de cette licence.
            </p>
            <p className='text-neutral-content text-xs'>
              {_('The complete source code of this version:')}{' '}
              <Link href='/code-source' className='text-primary underline'>
                {_('Source code')}
              </Link>
            </p>
          </div>
        </div>
      )}
    </Dialog>
  );
};
