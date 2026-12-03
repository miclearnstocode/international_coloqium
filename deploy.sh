#!/bin/bash

# 1. Navigate to the web root
cd ~/public_html || { echo "Failed to find public_html"; exit 1; }

# 2. Check if the zip file exists
if [ ! -f "out.zip" ]; then
  echo "❌ Error: out.zip not found in public_html."
  echo "Please upload your new out.zip via cPanel File Manager first."
  exit 1
fi

echo "🧹 Cleaning up old files (keeping .htaccess, api-proxy.php, out.zip)..."
find . -mindepth 1 -maxdepth 1 \
  ! -name '.htaccess' \
  ! -name 'api-proxy.php' \
  ! -name 'out.zip' \
  -exec rm -rf {} +

echo "📦 Extracting new build..."
unzip -qn out.zip

# 3. Handle the nested 'out' folder trap
if [ -d "out" ]; then
  echo "📂 Moving files out of the nested 'out' folder..."
  # -n: never overwrite existing files (protects .htaccess and api-proxy.php)
  mv -n out/* .
  mv -n out/.[!.]* . 2>/dev/null
  rm -rf out
fi

echo "🔁 Restoring protected files from backup if missing..."
mkdir -p ~/backup
[ -f ~/backup/.htaccess ]     && cp -n ~/backup/.htaccess ~/public_html/
[ -f ~/backup/api-proxy.php ] && cp -n ~/backup/api-proxy.php ~/public_html/

echo "🧹 Removing the zip file..."
rm -f out.zip

echo "🔒 Setting correct permissions..."
find . -type d -exec chmod 755 {} \;
find . -type f -exec chmod 644 {} \;

# 4. Sanity check
if [ ! -f api-proxy.php ] || ! grep -q "api-proxy.php" .htaccess 2>/dev/null; then
  echo "⚠️  Warning: api-proxy.php or its .htaccess rule is missing. API will return 403."
  exit 1
fi

echo "✅ Deployment complete! (.htaccess and api-proxy.php preserved)"