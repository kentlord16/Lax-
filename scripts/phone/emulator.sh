#!/usr/bin/env bash
# A pretend Android, up and running (for GitHub's machines: they have Android's tools and a processor that can do this).
set -euo pipefail
API=${API:-36}
IMG="system-images;android-$API;google_apis;x86_64"
LOG=${RUNNER_TEMP:-/tmp}/emulator.log
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
# (the tool that makes one and the one that starts it don't look in the same place unless they're told)
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
say() { echo "-- $(date +%T) $*"; }

if [ -e /dev/kvm ] && [ ! -w /dev/kvm ]; then sudo chmod 666 /dev/kvm; fi
say 'getting Android'
(yes || true) | timeout 120 sdkmanager --licenses >/dev/null 2>&1 || true
timeout 600 sdkmanager --install emulator platform-tools "$IMG" >/dev/null
echo no | avdmanager create avd --force -n lax -k "$IMG" -d pixel_5 >/dev/null
emulator -version | head -1 || true
emulator -list-avds
emulator -accel-check || true

booted() { [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; }
up=
# (the older way of drawing with no graphics chip locks the whole phone up once there's a floor full of men to draw)
for gpu in swangle_indirect swiftshader_indirect swiftshader auto; do
  say "starting it ($gpu)"
  nohup emulator -avd lax -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -camera-back none -camera-front none -gpu "$gpu" -memory 4096 -cores 3 >"$LOG" 2>&1 &
  me=$!
  for _ in $(seq 1 150); do
    if booted; then up=1; break; fi
    # (it can go without a word, and then there's nothing to wait for)
    if ! kill -0 "$me" 2>/dev/null; then break; fi
    sleep 2
  done
  if [ -n "$up" ]; then break; fi
  say 'that one never came up:'
  tail -30 "$LOG"
  kill "$me" 2>/dev/null || true
  sleep 5
done
[ -n "$up" ] || exit 1
say 'up'
adb shell getprop ro.build.fingerprint
# no help from the phone, and no locking up
for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 0; done
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put secure show_ime_with_hard_keyboard 1
# (the way most of them come: a swipe in from the edge is BACK)
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural || true
adb shell svc power stayon true
adb shell input keyevent 82
# (a very small screen: there's no graphics chip here, and every dot of it's work)
adb shell wm size 360x780
adb shell wm density 150
# (Google's own things have a great deal to do on a new phone, and we've no use for them)
for p in com.google.android.gms com.google.android.googlequicksearchbox com.google.android.apps.messaging com.google.android.apps.wellbeing; do
  adb shell pm disable-user --user 0 "$p" >/dev/null 2>&1 || true
done
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
say 'letting it settle'
sleep 45
echo "swipes for BACK (2 is yes): $(adb shell settings get secure navigation_mode)"
say 'ready'
