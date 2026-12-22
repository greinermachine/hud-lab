# HUD Lab

What if you could see openpilot’s predicted path on your windshield? I made a little browser demo to try it out, complete with a sunset drive and a few too many palm trees.

**[Try HUD Lab in your browser](https://greinermachine.github.io/hud-lab/)** · [Start with the road camera](https://greinermachine.github.io/hud-lab/?camera=1) · [Watch on YouTube](https://youtu.be/tcuiMVyTLwU)

## Take a spin

Press **Play** to ride through the exit ramp. Pause on a bend, then switch between **Sunset** and **Road camera** to compare the same prediction on both roads. The full 60-second clip (13.5 MB) loads only when you open the camera view. The demo uses recorded data and never accesses your camera or microphone.

* **Ribbon** traces the predicted path on the road. Pause on the ramp, set head shift to 5 cm and try image distances of 2.5 m and 10 m. The white dashes show the original line.
* **Time dots** put a dot at each half second of predicted travel that fits in view.
* **3s preview** puts the measured speed next to the model’s speed forecast. Jump to Slowdown. At 50 seconds the model predicts 20.24 mph. Three seconds later the recorded speed is 20.85 mph. That’s one example from this drive.

Space plays or pauses, the arrow keys step through frames, M flips the preview for a tabletop reflection and F toggles fullscreen. For offline use, unzip the source and open **index.html** in Chrome or Edge.

## Where the path comes from

The [openpilot demo replay](https://github.com/commaai/openpilot/blob/master/openpilot/tools/replay/README.md) supplies the numbers. The sunset road is drawn from those predictions, so a good fit on that road is expected. The camera replay lets you compare the same predictions with the original scene.

The 1,200 samples in `drive.js` are derived from openpilot 0.10.4 at 20 Hz. They include modelV2 positions, a three-second forecast, measured speed, camera calibration and estimated lead distance. The source route is `5beb9b58bd12b691|0000010a--a51155e496`. The clips play in the following order.

| Scene | Segment | Seconds in segment | Replay time |
| --- | --- | --- | --- |
| Ramp | 10 | 24–45 | 0–21 s |
| Freeway | 7 | 13–31 | 21–39 s |
| Slowdown | 12 | 29–50 | 39–60 s |

This is an independent software concept. The camera view is a fixed crop, and the head movement experiment models a single flat virtual image. Real windshield optics, latency, tracking and driver visibility are untested. Use it on a desk only.

## Rebuilding the footage for the film

The interactive demo already includes a compressed copy at `media/road.mp4`. For the higher-bitrate film source, run `python prepare_road.py` with Python 3.10+ and FFmpeg. This downloads about 112 MB of public narrow-camera files from comma.ai, verifies their checksums and crops the matching frames into `road.mp4` at the project root. If you already have the source segments, use `python prepare_road.py --local PATH_TO_FOLDER` with files named `10.fcamera.hevc`, `7.fcamera.hevc` and `12.fcamera.hevc`.

The original videos are excluded from this repository. Please check permission before republishing footage.

## Tinker with it

* `hud.js` draws the displays and models parallax. `render.js` projects the predictions into camera coordinates.
* `sunset.js` draws the skyline, palms, cars and road. `player.js` handles playback.
* `film/render.cjs` edits the 52-second video using the same renderer. `film/music.py` synthesizes the instrumental track.

To render, install Node.js 22+, Python and FFmpeg, then run the following commands from the project root. If you want the mixed cut, prepare the camera replay first. Without it you get an animated version. Allow about 3 GB for temporary video files.

```sh
npm ci --prefix film
python -m pip install numpy scipy
python film/build.py
```

The output is `film/HUD Lab - Sunset Drive.mp4`. To test playback, install Chrome and the Python `playwright` package, then run `python test_replay.py`.

Road footage and prediction data come from comma.ai’s openpilot demo drive. HUD Lab is a personal side project.
