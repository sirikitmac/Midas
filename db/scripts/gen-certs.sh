#!/bin/bash
# Creates a small private certificate authority (CA) and a server certificate signed by it.
# Run it inside the Midas image (see db/README.md) so you don't need OpenSSL on Windows.
#   ca.crt     -> give this to clients (pgAdmin, the Next.js app) so they can verify the server
#   server.crt -> the server's certificate
#   server.key -> the server's private key (never commit it; db/certs is gitignored)
#
# Usage: gen-certs.sh [extra hostname or IP for the certificate, e.g. your Tailscale IP]
set -euo pipefail

OUT="${CERTS_OUT:-/certs-out}"
EXTRA="${1:-}"
mkdir -p "$OUT"
cd "$OUT"

SAN="DNS:localhost,DNS:midas-db,IP:127.0.0.1"
if [ -n "$EXTRA" ]; then
  if [[ "$EXTRA" =~ ^[0-9.]+$ ]]; then SAN="$SAN,IP:$EXTRA"; else SAN="$SAN,DNS:$EXTRA"; fi
fi

# 1. Certificate authority (valid 2 years)
openssl req -new -x509 -days 730 -nodes -newkey rsa:4096 \
  -keyout ca.key -out ca.crt -subj "/CN=Midas Local CA"

# 2. Server key + certificate request, then sign it with the CA (valid 1 year)
openssl req -new -nodes -newkey rsa:2048 \
  -keyout server.key -out server.csr -subj "/CN=midas-db"
printf "subjectAltName=%s\nextendedKeyUsage=serverAuth\n" "$SAN" > server.ext
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -days 365 -out server.crt -extfile server.ext

rm -f server.csr server.ext ca.srl
echo "Certificates written. Subject Alternative Names: $SAN"
