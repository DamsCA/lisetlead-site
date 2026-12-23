import { useRef } from 'react';
import { useSettingsStore } from '@/store/settingsStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { buildTTSMediaMetadata } from '@/utils/ttsMetadata';
import { useTranslation } from '@/hooks/useTranslation';
import { getMediaSession, TauriMediaSession } from '@/libs/mediaSession';
import { fetchImageAsBase64 } from '@/utils/image';
import { fermerSilence, ouvrirSilence } from '@/utils/silence';

interface UseTTSMediaSessionProps {
  bookKey: string;
}

export const useTTSMediaSession = ({ bookKey }: UseTTSMediaSessionProps) => {
  const _ = useTranslation();
  const { settings } = useSettingsStore();
  const { getBookData } = useBookDataStore();
  const { getProgress, getViewSettings } = useReaderStore();

  const mediaSessionRef = useRef<TauriMediaSession | MediaSession | null>(null);
  const unblockerAudioRef = useRef<HTMLAudioElement | null>(null);

  // this enables WebAudio to play even when the mute toggle switch is ON
  const unblockAudio = () => {
    if (unblockerAudioRef.current) return;
    unblockerAudioRef.current = ouvrirSilence();
    unblockerAudioRef.current.addEventListener(
      'play',
      () => {
        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = null;
        }
      },
      { once: true },
    );
    unblockerAudioRef.current.play();
  };

  // On an iPhone the silence stops and starts with the voice: left alone, it is a
  // sound that plays, and the locked screen says « pause » for a voice at rest. The
  // app keeps the page awake itself (native: SoundKeeper.swift).
  const followVoice = (reading: boolean) => {
    const silence = unblockerAudioRef.current;
    if (!silence) return;
    if (!reading) silence.pause();
    else if (silence.paused) void silence.play().catch(() => {});
  };

  const releaseUnblockAudio = () => {
    if (!unblockerAudioRef.current) return;
    try {
      fermerSilence(unblockerAudioRef.current);
      unblockerAudioRef.current = null;
      console.log('Unblock audio released');
    } catch (err) {
      console.warn('Error releasing unblock audio:', err);
    }
  };

  const initMediaSession = async () => {
    const mediaSession = getMediaSession();
    if (!mediaSession) return;

    mediaSessionRef.current = mediaSession;

    if (mediaSession instanceof TauriMediaSession) {
      const bookData = getBookData(bookKey);
      const progress = getProgress(bookKey);
      const viewSettings = getViewSettings(bookKey);
      if (!bookData || !bookData.book) return;
      const { title, author, coverImageUrl } = bookData.book;
      const { sectionLabel } = progress || {};
      const ttsMediaMetadataMode = viewSettings?.ttsMediaMetadata ?? 'sentence';

      let artworkImage = '/icon.png';
      try {
        artworkImage = await fetchImageAsBase64(coverImageUrl || '/icon.png');
      } catch {
        artworkImage = await fetchImageAsBase64('/icon.png');
      }

      await mediaSession.setActive({
        active: true,
        keepAppInForeground: settings.alwaysInForeground,
        notificationTitle: _('Read Aloud'),
        notificationText: _('Ready to read aloud'),
        foregroundServiceTitle: _('Read Aloud'),
        foregroundServiceText: _('Ready to read aloud'),
      });
      const metadata = buildTTSMediaMetadata({
        markText: title,
        markName: '0',
        sectionLabel: sectionLabel || '',
        title,
        author,
        ttsMediaMetadata: ttsMediaMetadataMode,
      });
      mediaSession.updateMetadata({
        title: metadata.title,
        artist: metadata.artist,
        album: metadata.album,
        artwork: artworkImage,
      });
    }
  };

  const deinitMediaSession = async () => {
    if (mediaSessionRef.current && mediaSessionRef.current instanceof TauriMediaSession) {
      await mediaSessionRef.current.setActive({
        active: false,
        keepAppInForeground: settings.alwaysInForeground,
      });
    }
    mediaSessionRef.current = null;
  };

  return {
    mediaSessionRef,
    unblockerAudioRef,
    unblockAudio,
    followVoice,
    releaseUnblockAudio,
    initMediaSession,
    deinitMediaSession,
  };
};
