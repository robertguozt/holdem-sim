#!/bin/zsh
# Builds "Holdem Sim.app" into ./build and copies it to ~/Applications.
set -euo pipefail
cd "$(dirname "$0")"
APP="build/Holdem Sim.app"
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -O -swift-version 5 -o "$APP/Contents/MacOS/HoldemSim" src/main.swift
node test/sim.test.js >/dev/null && echo "Engine tests passed" || { echo "Engine tests FAILED"; exit 1; }
cp -R web "$APP/Contents/Resources/web"

# Icon
mkdir -p build/icon.iconset
swiftc -swift-version 5 -o build/mkicon src/icon.swift
./build/mkicon build/icon-1024.png
for s in 16 32 128 256 512; do
  sips -z $s $s build/icon-1024.png --out build/icon.iconset/icon_${s}x${s}.png >/dev/null
  sips -z $((s*2)) $((s*2)) build/icon-1024.png --out build/icon.iconset/icon_${s}x${s}@2x.png >/dev/null
done
iconutil -c icns build/icon.iconset -o "$APP/Contents/Resources/AppIcon.icns"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Holdem Sim</string>
  <key>CFBundleDisplayName</key><string>Hold'em Sim</string>
  <key>CFBundleIdentifier</key><string>local.holdem-sim</string>
  <key>CFBundleExecutable</key><string>HoldemSim</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST

codesign --force --deep -s - "$APP"
rm -rf ~/Applications/"Holdem Sim.app"
cp -R "$APP" ~/Applications/
echo "Built: ~/Applications/Holdem Sim.app"
