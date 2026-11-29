import { useRouter } from 'next/navigation';
import { useEnv } from '@/context/EnvContext';
import { useAuth } from '@/context/AuthContext';
import { deleteUser } from '@/libs/user';
import { eventDispatcher } from '@/utils/event';
import { saveSysSettings } from '@/helpers/settings';
import { viderEtagere } from '@/libs/ouiread/etagereDuCompte';
import { navigateToLibrary, navigateToResetPassword, navigateToUpdatePassword } from '@/utils/nav';

export const useUserActions = () => {
  const router = useRouter();
  const { envConfig, appService } = useEnv();
  const { logout } = useAuth();

  const handleLogout = async () => {
    // The account's books leave this browser with it; they stay online and
    // come back at its next sign-in (libs/ouiread/etagereDuCompte.ts). Done
    // before signing out (29 Nov 2026): signing out first sent the page back
    // to the library, which reloaded and rewrote the old list meanwhile.
    if (appService) {
      try {
        await viderEtagere(appService, envConfig);
      } catch (error) {
        console.warn('Shelf: could not clear it at sign-out', error);
      }
    }
    await logout();
    saveSysSettings(envConfig, 'keepLogin', false);
    navigateToLibrary(router);
  };

  const handleResetPassword = () => {
    navigateToResetPassword(router);
  };

  const handleUpdateEmail = () => {
    navigateToUpdatePassword(router);
  };

  const handleConfirmDelete = async (errorMessage: string) => {
    try {
      await deleteUser();
      await handleLogout();
    } catch (error) {
      console.error('Error deleting user:', error);
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: errorMessage,
      });
    }
  };

  return {
    handleLogout,
    handleUpdateEmail,
    handleResetPassword,
    handleConfirmDelete,
  };
};
