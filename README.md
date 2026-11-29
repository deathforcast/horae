# Horae

Offline fasting tracker for iOS and Android. Slice 1 is the fast: choose a plan, start whenever you want, and keep the result. No ads, no account, no paywall. Elapsed time is calculated from the start timestamp, so leaving the app does not pause it.

The product name is `APP_NAME` in `src/config.ts`. Keeping the database file named `fastfit.db` only preserves Expo Go data inside the same slug scope, and renaming the slug from fastfit to horae already moved that scope; that is acceptable before release.

## Run

```bash
npm install
npm run web
```

Expo prints a localhost URL. For a phone, install Expo Go and run `npm start`. An Android emulator can use `npm run android`. The iOS simulator needs macOS and `npm run ios`.

## Checks

```bash
npm test
npm run typecheck
npm run lint
```

Tests cover plan presets and custom hours, elapsed / remaining / overtime, count-up versus count-down, and a sqlite round trip: start, reopen the database, edit the start, end, and read history back. Workout tests cover phase math (including a reload mid-rest), saving a session, and whether a fast was active when the workout started.

## Layout

- `src/domain` — fasting plan, active fast, completed fast, timer math
- `src/workouts` — exercises, routines, the work/rest clock, screen state
- `src/db` — sqlite tables and repositories. The app opens them with expo-sqlite. Tests use the same repositories on node:sqlite
- `src/fasting` — fast screen state and the display clock
- `src/components` — plan picker, workout player, progress ring, history
- `app` — Expo Router. Today, Workouts, and History

Water, a week timeline, charts, and backup are later slices. They can be new modules, tables, and routes beside these.

## This slice

- Presets 16:8, 18:6, 20:4, and OMAD (23:1), plus a custom length from 1 to 168 hours
- Start at any time. A ring shows progress. Switch between count up and count down. After the goal, the fast keeps going and shows the overtime
- End early or late. Move the start time
- The running fast is stored locally and restored from its start time
- Finished fasts are listed newest first

## Workouts

Four built-in routines, all bodyweight: a 7-minute full body, a beginner 10, a fasted low-intensity mobility routine, and a core finisher. The player counts down work and rest from timestamps, so a reload mid-rest keeps the time that is left. Pause, resume, skip, and quit are stored with the session. A finished, partial, skipped, or quit workout is saved on this phone, including whether a fast was open when it started. History lists fasts and workouts together, newest first.
