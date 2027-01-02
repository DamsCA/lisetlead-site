import { invoke } from '@tauri-apps/api/core';

// The daily reading reminder, kept by the phone itself (ReadingReminders.kt and
// .swift in the native-bridge plugin). Apart from utils/bridge.ts only because
// every page loads this one, the site's too (components/RappelLecture).

/** Said by the phone at a tap on a reminder: the app may already be on screen. */
export const RAPPEL_TOUCHE = 'lel-rappel-touche';
/** Said to the month's page (app/mois) when that reminder was about it. */
export const RAPPEL_DU_MOIS = 'lel-rappel-du-mois';

export interface ReadingReminderState {
  enabled: boolean;
  permission: 'granted' | 'denied' | 'prompt';
  /** The app was just opened from a reminder. Said once. */
  opened: boolean;
}

export async function readingReminderState(): Promise<ReadingReminderState> {
  return invoke<ReadingReminderState>('plugin:native-bridge|reading_reminder_state');
}

export async function requestReadingReminderPermission(): Promise<
  Pick<ReadingReminderState, 'permission'>
> {
  return invoke('plugin:native-bridge|request_reading_reminder_permission');
}

/** Replaces every reminder planned so far. `at` is on the phone's own clock: 2026-12-23T19:00. */
export async function setReadingReminders(request: {
  enabled: boolean;
  reminders: Array<{
    at: string;
    title: string;
    body: string;
    always?: boolean;
    until?: string;
  }>;
}): Promise<void> {
  await invoke('plugin:native-bridge|set_reading_reminders', request);
}

/** This phone's address for the notifications we send (PushMessages); empty when it has none. */
export async function pushToken(): Promise<{ type: 'fcm' | 'apns'; token: string }> {
  return invoke('plugin:native-bridge|push_token');
}

/** The page of the one that was just tapped; empty otherwise. Said once. */
export async function takePushLink(): Promise<{ link: string }> {
  return invoke('plugin:native-bridge|take_push_link');
}
