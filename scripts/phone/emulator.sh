#!/usr/bin/env bash
# A pretend Android, up and running (for GitHub's machines: they have Android's tools and a processor that can do this).
set -euo pipefail
API=${API:-36}
IMG="system-images;android-$API;google_apis;x86_64"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
if [ -e /dev/kvm ] && [ ! -w /dev/kvm ]; then sudo chmod 666 /dev/kvm; fi
(yes || true) | sdkmanager --licenses >/dev/null 2>&1 || true
sdkmanager --install emulator platform-tools "$IMG" >/dev/null
echo no | avdmanager create avd --force -n lax -k "$IMG" -d pixel_5 >/dev/null
nohup emulator -avd lax -no-window -no-audio -no-boot-anim -no-snapshot -camera-back none -camera-front none -gpu swiftshader_indirect -memory 4096 -cores 4 >/tmp/emulator.log 2>&1 &
adb wait-for-device
for _ in $(seq 1 180); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
  sleep 2
done
adb shell getprop ro.build.fingerprint
# no help from the phone, and no locking up
for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 0; done
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell svc power stayon true
adb shell input keyevent 82
# (a small screen: there's no graphics chip here)
adb shell wm size 720x1560
adb shell wm density 300
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
