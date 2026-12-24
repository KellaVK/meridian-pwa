# Meridian

A standalone, offline-capable clock with world clocks, alarms, multiple timers, and its original performer stopwatch.

[Open Meridian](https://kellavk.github.io/meridian-pwa/)

## Run or install

Open the live app in Safari on iPhone and choose **Add to Home Screen** from the Share menu. In Chrome on Android, use **Install app**. Open it online once to cache the app for offline use.

To run the app locally, run `python3 -m http.server 8765` from the repository root and open `http://localhost:8765/`.

## Performer setup

1. Hold the **Stopwatch** tab (or the time readout) for about a second to open performer setup, or press **Alt+M** (**Option+M** on Mac).
2. Enter numbers such as `07, 23, 48`, choose **Lap and Stop**, **Lap only**, or **Stop only**, then select **Arm routine**. To reuse the setup, give it a name and select **Save routine**. Saved routines are stored on the current browser. Each performance must be armed again.
3. Start the stopwatch. Each matching action consumes the next number and advances the reading to the first matching hundredth, up to `0.99` seconds ahead. Laps show cumulative time. With no numbers left, the stopwatch resumes ordinary timing. **Reset** clears the clock and laps. **Disarm** clears any remaining numbers.


## Standard clock features

* Stopwatch: original cumulative lap readings by default, optional individual split display with quickest and slowest highlights. Performer arming returns the lap display to cumulative time.

* World Clock: search IANA cities/time zones, add, remove and reorder saved cities, see local day differences and daylight-saving-aware offsets.
* Alarms: editable clock time, label, one-time or repeating weekdays, enable/disable, delete, next-alarm summary and configurable snooze.
* Timers: inline duration selectors, quick durations, custom hours/minutes/seconds, labels, multiple concurrent timers, pause/resume/repeat/remove, clearable recent timers, visual progress rings, estimated end time and deadlines persisted across reload.
* Alerts: local in-app messages, optional system notifications (when supported and explicitly enabled), and vibration where the browser supports it. A separate generated alarm sound was not included because its transfer failed.

Browsers can suspend background pages, especially installed iPhone web apps. Unlike the system Clock, Meridian cannot guarantee an audible or on-time alarm while the browser is suspended or closed. On return, the clock reevaluates deadlines and raises overdue alerts. Do not depend on it as your only wake-up alarm.

## Tests

Run `node --test tests/*.test.mjs` in the repository root. No npm install or build step is needed.
