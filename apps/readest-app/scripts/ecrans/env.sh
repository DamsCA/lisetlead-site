#!/usr/bin/env bash
# Usage: scripts/ecrans/env.sh <ios|android>, on GitHub, from apps/readest-app.
#
# Writes .env.local for a store app. The app and the screens that renew it must be built with
# the very same settings: they all come from here (build-ios-lisetlead.yml,
# build-android-lisetlead.yml, ecrans.yml).
set -euo pipefail
case "${1:?ios or android}" in
  ios)
    boutique=appstore
    # The App Store subscriptions (approved by Apple on 30 Nov 2026).
    produits=lisetlead.plus.mensuel,lisetlead.plus.annuel
    ;;
  android)
    boutique=playstore
    produits=lisetlead_plus:mensuel,lisetlead_plus:annuel
    ;;
  *) echo "ios or android" >&2; exit 1 ;;
esac
cat > .env.local <<ENV
NEXT_PUBLIC_APP_PLATFORM=tauri
NEXT_PUBLIC_DIST_CHANNEL=$boutique
NEXT_PUBLIC_DISABLE_UPDATER=true
NEXT_PUBLIC_CLOUD_ENABLED=true
NEXT_PUBLIC_AUTH_PROVIDERS=${OUIREAD_AUTH_PROVIDERS?}
NEXT_PUBLIC_AUTH_EMAILS_ENABLED=${OUIREAD_AUTH_EMAILS_ENABLED?}
NEXT_PUBLIC_PAYMENTS_ENABLED=${OUIREAD_PAYMENTS_ENABLED?}
NEXT_PUBLIC_DEEPLINK_CALLBACK=lisetlead://connexion
NEXT_PUBLIC_IAP_PRODUCT_IDS=$produits
NEXT_PUBLIC_API_BASE_URL=https://lisetlead.com
NEXT_PUBLIC_NODE_BASE_URL=https://lisetlead.com
# Public values, the same as wrangler.toml.
NEXT_PUBLIC_SUPABASE_URL=https://wwpqbnjktkpdpdaekfdu.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_qzt_yL80wNJMJc__dfLbsA_JFXnmgR4
ENV
