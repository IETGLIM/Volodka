# Prologue trailer capture

The opening film can be recorded without gameplay controls or the boot/loading screen.

## Browser URLs

Run the development or production build, then open:

- Landscape 16:9: `/?trailer=1`
- Vertical 9:16 for Reels, Shorts and TikTok: `/?trailer=1&format=vertical`

The capture mode starts directly on the authored 3D film, keeps full camera motion even when the operating system requests reduced motion, hides the skip button and phase progress, and ignores click/Space skip input. It then continues into the existing title card and gameplay handoff.

## Recording

1. Set the browser viewport to the target output size (1920×1080 for landscape or 1080×1920 for vertical).
2. Open the matching URL and wait for the first frame to settle.
3. Record the browser/game viewport with OBS or another screen recorder, including desktop audio.
4. Let the sequence finish without interacting with the page.

The authored film contains 25 shots and exactly 180 seconds of shot time. The
title card and gameplay handoff follow it, so the complete browser capture runs
longer than three minutes. Leave the recording active until the handoff finishes.

The capture frame is centered on a black background and keeps the selected aspect ratio. The normal in-game prologue is unchanged when `trailer=1` is absent.
