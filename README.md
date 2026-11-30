# Breathe

A free, minimal breathing app. No accounts, no ads, no tracking, no subscriptions. Everything runs on your device.

## Features

- **32 breathing patterns** in 7 categories: Calm, Sleep, Focus, Energy, Pranayama, Health and Experimental.
  - Includes box breathing, 4-7-8, the physiological sigh, coherent/resonance breathing, alternate nostril, Kapalabhati, Bhastrika, Breath of Fire and Buteyko-style reduced breathing.
- **Experimental patterns:** Golden Ratio (φ), Golden Cascade, Golden Spiral, Fibonacci 3·5·8, Fibonacci Ladder, Fibonacci Square, Silver Ratio, Prime Ladder, Pi Breathing and Variability Training.
- **Custom patterns:** set your own inhale, hold, exhale and hold-empty times.
- **Guided Wim Hof session:** choose rounds, breaths per round, pace and recovery hold. Each round has power breaths, a hold timer and a recovery breath, and the session ends with a chart of your hold times.
- **Complete Wim Hof guide:** safety, technique, the science, a 4-week plan, cold exposure, variations, common mistakes and an FAQ.
- **Real recorded breath sounds and a singing bowl.** The clips are time-stretched to fit each phase without changing pitch.
- **Voice guidance.** The Android app uses the phone's native text-to-speech (Google TTS) and lets you pick a voice.
- Adjustable pace and duration, an animated orb with a phase ring, and the screen stays on during sessions.
- Works offline.

## Install on Android

Download `Breathe.apk` from the [latest release](../../releases/latest) and open it on your phone. You may need to allow installs from your browser or file manager.

### Auto update

The app checks this repo's latest GitHub Release every time it opens. If a newer version is out, a banner offers the new APK. Download it and open it to install over the old version, and your settings are kept. To publish an update:

1. Raise the version in `www/js/app.js` (`APP_VERSION`) and in `android/app/build.gradle` (`versionName`, plus `versionCode`).
2. Build the APK.
3. Create a release tagged `vX.Y.Z` with the APK attached.

Updates must be signed with the same key as the installed app.

## Run in a browser

```
python -m http.server 5173 -d www
```

Then open http://localhost:5173.

## Build the APK yourself

You need Node 18+, JDK 17 and the Android SDK.

```
npm install
npx cap sync android
cd android && ./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Audio credits

All recordings come from Wikimedia Commons and are in the **public domain**:

- Inhale / exhale: *Windy breath.ogg* by stilgar
- Power breaths: *Heavy breathing 3.ogg* by ezwa
- Bell: *SingingBowl1.ogg* by BambooBeast

## Disclaimer

This app is not medical advice. It is not affiliated with the official Wim Hof Method. Never do breath holds in or near water, or while driving.
