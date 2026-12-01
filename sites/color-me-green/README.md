# Color Me Green — CMG27 error screen

A Windows-style error screen that types itself out, tears apart, and turns
green. Built for the project reveal: the screen is blue for the whole message
and goes green on the reboot, so "color me green" is the payoff rather than a
line of copy.

## The copy

Shown verbatim, exactly as supplied:

```
an error has occurred

beginning to reboot project "color me green"

please enter cntrl+alt+delete to begin reboot CMG27*
```

To change any of it, edit `L1` / `L2` / `L3` at the top of `cmg.js`. The
header box text is `HEAD` and the footer line is `FOOT`.

## Why the text is drawn and not generated

An image model will not reproduce `CMG27*` or `cntrl+alt+delete` reliably —
it rewrites short strings and invents characters. So nothing in the message is
generated. The screen is composed on a 640×360 buffer as an 80×22 grid of 8×16
character cells, which is VGA text-mode geometry, then upscaled ×3 with
smoothing off to 1920×1080. That is also what keeps the type chunky instead of
looking like antialiased web text on a blue rectangle.

Generation is used for the one thing it is good at: the physical monitor.

## Two versions

| File | What it is |
| :- | :- |
| `index.html` | the flat 16:9 screen, full bleed |
| `crt.html` | the same screen warped into a photographed CRT in a dark room |

Both draw from `cmg.js`. The drawing code is not duplicated — change it once
and both follow.

## How the CRT composite works

The plate was generated with its screen a flat, solid magenta. That single
choice does two jobs, because magenta appears nowhere else in a dark room:

1. **Geometry.** `tools/find-screen.mjs` keys the magenta and takes the
   extremes of `x+y` and `x−y` to recover the four screen corners. `crt.html`
   solves a projective transform onto those corners, so the screen sits in the
   glass at the monitor's real angle. An affine transform cannot do this — the
   monitor is angled, so opposite edges are not parallel on screen.

2. **Light.** `tools/prep-plate.mjs` treats the magenta *excess* at each pixel
   as a measurement of how much screen light landed on that surface: strong on
   the bezel, weaker on the desk, zero in shadow. It splits the plate into
   `crt-base.png` (the room with the screen light subtracted out) and
   `crt-light.png` (the screen's own contribution, greyscale).

So the room glow is not a radial gradient pasted over the photo. It is the
photograph's own falloff, re-tinted every frame with the colour `cmg.js` says
the screen is emitting. That is why the bezel and the desk turn green when the
screen does.

## Timing

The whole animation is a pure function of time — `render(t)` draws the frame
at `t` and nothing carries state between frames. Frames are stepped through
`window.__seek`, so a recording is frame-exact rather than dependent on how
fast the headless browser runs, and re-recording gives byte-identical output.

Retime the piece in one place: the `T` table at the top of `cmg.js`.

| Beat | Seconds |
| :- | :- |
| tube powers on, line opens | 0.0 – 0.8 |
| message types in | 1.25 – 7.15 |
| `Press any key to continue` | 7.35 – 8.1 |
| ctrl+alt+delete, hard tear | 8.7 – 9.35 |
| blue bleeds to green | 9.35 – 10.85 |
| green holds and settles | 10.85 – 12.55 |
| collapse to a line, black | 12.55 – 13.2 |

## Rebuilding

```bash
npm install

# 1. the monitor plate (needs KIE_AI_API_KEY; ~28 credits per still)
node ../../plugins/nateherk-design/skills/scroll-craft/scripts/kie.mjs \
  still "$(cat out/gen/prompt.txt)" out/gen/crt-a.png --ar 16:9

# 2. key the screen corners, then split base and light map
node tools/find-screen.mjs out/gen/crt-a.png     # paste corners into crt.html
node tools/prep-plate.mjs  out/gen/crt-a.png

# 3. record and encode
FPS=30 node tools/record.mjs out/frames
PAGE=crt.html FPS=30 node tools/record.mjs out/frames-crt

ffmpeg -y -framerate 30 -i out/frames/%05d.png \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -movflags +faststart \
  out/cmg27-screen-1080p.mp4
```

If you regenerate the plate, the monitor will sit differently in frame, so
step 2 is not optional — `QUAD` in `crt.html` has to be updated from the new
`find-screen` output.

## Notes

- `out/` is gitignored (frames and video). `assets/` holds the two processed
  plate images the pages actually need, so a fresh clone still renders.
- Kept as supplied: `cntrl+alt+delete`, rather than `ctrl`. Change `L3` in
  `cmg.js` if that was a typo rather than a choice.
- The header box reads `Windows` to match the reference screenshots. It is
  `HEAD` in `cmg.js` if you would rather it said something of your own.
