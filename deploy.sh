#!/bin/bash

cd ~/public_html || { echo "Failed to find public_html"; exit 1; }

if [ ! -f "out.zip" ]; then
  echo "❌ Error: out.zip not found in public_html."
  echo "Please upload your new out.zip via cPanel File Manager first."
  exit 1
fi

STAGE=~/deploy_stage

echo "📦 Extracting build to staging..."
rm -rf "$STAGE" && mkdir -p "$STAGE"
unzip -q out.zip -d "$STAGE" || { echo "❌ unzip failed. Live site untouched."; exit 1; }

# Handle the nested 'out' folder trap
SRC="$STAGE"
[ -d "$STAGE/out" ] && SRC="$STAGE/out"

# Build must never replace these two files
rm -f "$SRC/.htaccess" "$SRC/api-proxy.php"

# Sanity check before deleting anything
[ -f "$SRC/index.html" ] || { echo "❌ No index.html in build. Live site untouched."; rm -rf "$STAGE"; exit 1; }

echo "🧹 Cleaning old files (keeping .htaccess, api-proxy.php, out.zip)..."
find . -mindepth 1 -maxdepth 1 \
  ! -name '.htaccess' \
  ! -name 'api-proxy.php' \
  ! -name 'out.zip' \
  -exec rm -rf {} +

echo "🚚 Copying new build..."
cp -a "$SRC"/. ~/public_html/

rm -rf "$STAGE"
rm -f out.zip

echo "🔒 Setting permissions (skipping .htaccess)..."
find . -type d -exec chmod 755 {} \;
find . -type f ! -name '.htaccess' -exec chmod 644 {} \;

# Read-only check, never modifies anything
if [ ! -f api-proxy.php ]; then
  echo "⚠️  api-proxy.php missing. API will return 403."
fi
if grep -q "\[P" .htaccess 2>/dev/null; then
  echo "⚠️  .htaccess has a [P] rule. API will return 403."
fi

echo "✅ Deployment complete. .htaccess and api-proxy.php untouched."