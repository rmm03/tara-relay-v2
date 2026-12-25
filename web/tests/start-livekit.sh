#!/bin/sh
# Starts a throwaway LiveKit server and gives the LOCAL Supabase its built-in test keys.
set -eu
docker run -d --rm --name tararelay_livekit --network host livekit/livekit-server:v1.14.1 --dev --bind 127.0.0.1 --node-ip 127.0.0.1
docker exec supabase_db_tararelay psql -U postgres -v ON_ERROR_STOP=1 -qc "select vault.create_secret('devkey', 'livekit_api_key'), vault.create_secret('secret', 'livekit_api_secret')"
