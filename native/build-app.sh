#!/bin/zsh
# Construit Ludo.app (fenêtre native + serveur intégré) et l'installe dans /Applications.
#   zsh native/build-app.sh            → construit et installe
#   zsh native/build-app.sh --no-install
set -euo pipefail
ROOT="${0:A:h:h}"
OUT="$ROOT/build"
APP="$OUT/Ludo.app"
VERSION=$(node -p "require('$ROOT/package.json').version")

rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/ludo"

echo "• Compilation de la fenêtre native…"
swiftc -O -target arm64-apple-macos13 -o "$APP/Contents/MacOS/Ludo" "$ROOT/native/main.swift" -framework AppKit -framework WebKit -framework GameController

echo "• Copie de l'application…"
cp -R "$ROOT/server.js" "$ROOT/package.json" "$ROOT/lib" "$ROOT/public" "$APP/Contents/Resources/ludo/"

echo "• Icône…"
TMP=$(mktemp -d); SET="$TMP/Ludo.iconset"; mkdir "$SET"
swift "$ROOT/native/render-icon.swift" "$ROOT/public/icon.svg" "$TMP/icon.png" >/dev/null
for s in 16 32 128 256 512; do
  sips -z $s $s "$TMP/icon.png" --out "$SET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$TMP/icon.png" --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$APP/Contents/Resources/AppIcon.icns"
rm -rf "$TMP"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Ludo</string>
  <key>CFBundleDisplayName</key><string>Ludo</string>
  <key>CFBundleIdentifier</key><string>local.ludo.app</string>
  <key>CFBundleExecutable</key><string>Ludo</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$(date +%Y%m%d%H%M)</string>
  <key>CFBundleDevelopmentRegion</key><string>fr</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.games</string>
  <key>GCSupportsControllerUserInteraction</key><true/>
  <key>GCSupportedGameControllers</key><array><dict><key>ProfileName</key><string>ExtendedGamepad</string></dict></array>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>NSHumanReadableCopyright</key><string>Ludothèque personnelle</string>
</dict></plist>
PLIST

codesign --force --deep --sign - "$APP" >/dev/null 2>&1
echo "✓ Construit : $APP"

if [[ "${1:-}" != "--no-install" ]]; then
  osascript -e 'tell application "Ludo" to quit' >/dev/null 2>&1 || true
  rm -rf /Applications/Ludo.app
  cp -R "$APP" /Applications/
  echo "✓ Installé : /Applications/Ludo.app"
fi
