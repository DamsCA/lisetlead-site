-- Lis et Lead, 30 Nov 2026: the notifications (libs/ouiread/notifications.ts).
-- Read and written by the server (service role) only: RLS on, no policy.

-- One row per device that receives them: a browser's Web Push subscription
-- (adresse = its endpoint, with its two keys) or the phone app's Expo push token
-- (adresse = « ExponentPushToken[…] »). Deleted when the reader turns them off,
-- or when the push service says the device is gone.
CREATE TABLE IF NOT EXISTS public.notif_abonnements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('web', 'expo')),
  adresse text NOT NULL UNIQUE,
  p256dh text,
  auth text,
  appareil text,
  cree_le timestamptz NOT NULL DEFAULT now(),
  vu_le timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notif_abonnements_user_id ON public.notif_abonnements (user_id);

ALTER TABLE public.notif_abonnements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notif_abonnements FROM anon, authenticated;

-- One row per reader and UTC day a notification went out: at most one a day,
-- and the history of what was sent.
CREATE TABLE IF NOT EXISTS public.notif_envois (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  jour date NOT NULL,
  titre text NOT NULL,
  corps text NOT NULL,
  lien text,
  envoye_le timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, jour)
);

ALTER TABLE public.notif_envois ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notif_envois FROM anon, authenticated;
