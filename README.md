# Meridian Stopwatch

A standalone, offline-capable stopwatch and performer tool.

[Open Meridian](https://kellavk.github.io/meridian-pwa/)

## Run or install

Open the live app in Safari on iPhone and choose **Add to Home Screen** from the Share menu. In Chrome on Android, use **Install app**. Open it online once to cache the app for offline use.

To run the app locally, run `python3 -m http.server 8765` from the repository root and open `http://localhost:8765/`.

## Performer setup

1. Hold the **Stopwatch** tab (or the time readout) for about a second to open performer setup, or press **Alt+M** (**Option+M** on Mac).
2. Enter numbers such as `07, 23, 48`, choose **Lap and Stop**, **Lap only**, or **Stop only**, then select **Arm routine**. To reuse the setup, give it a name and select **Save routine**. Saved routines are stored on the current browser. Each performance must be armed again.
3. Start the stopwatch. Each matching action consumes the next number and advances the reading to the first matching hundredth, up to `0.99` seconds ahead. Laps show cumulative time. With no numbers left, the stopwatch resumes ordinary timing. **Reset** clears the clock and laps. **Disarm** clears any remaining numbers.
