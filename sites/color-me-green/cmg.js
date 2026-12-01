/* Color Me Green - CMG27 error screen renderer.

   The whole animation is a pure function of time: render(t) draws the frame at
   t seconds and nothing carries state between frames. That is what lets
   tools/record.mjs step frames deterministically, and what lets the flat
   screen and the CRT composite share one source of truth.

   Shared by index.html (flat 16:9) and crt.html (warped into a photographed
   monitor). Do not duplicate the drawing code into either page. */
(function (global) {
  "use strict";

  global.CMG = { create: create };

  function create(outCanvas) {

  "use strict";

  /* ---------------------------------------------------------------- grid --
     80 columns x 22 rows of 8x16 cells. Every glyph is drawn into its own
     cell at a fixed 8px advance, so the text sits on a real character grid
     the way a text-mode screen does, rather than wherever the font's own
     metrics happen to put it. */
  var COLS = 80, ROWS = 22, CW = 8, CH = 16;
  var W = COLS * CW;          // 640
  var H = ROWS * CH;          // 352, padded to 360 below
  var BUF_W = 640, BUF_H = 360;
  var SCALE = 3;              // 1920x1080
  var PAD_Y = (BUF_H - H) / 2;

  var DUR = 13.2;

  /* ------------------------------------------------------------- palette --
     VGA blue and VGA green, so the turn at the end lands inside the same
     palette the screen started in. */
  var BLUE  = [0x00, 0x00, 0xAA];
  var GREEN = [0x00, 0xAA, 0x22];
  var WHITE = [0xFF, 0xFF, 0xFF];
  var GREY  = [0xAA, 0xAA, 0xAA];

  /* ---------------------------------------------------------------- copy --
     Verbatim as supplied. */
  var L1 = 'an error has occurred';
  var L2 = 'beginning to reboot project "color me green"';
  var L3 = 'please enter cntrl+alt+delete to begin reboot CMG27*';
  var FOOT = 'Press any key to continue _';
  var HEAD = ' Windows ';

  /* ------------------------------------------------------------ timeline --
     One place to retime the whole piece. */
  var T = {
    crtOn:   [0.00, 0.42],
    fill:    [0.42, 0.78],
    header:  [0.80, 1.12],
    l1:      [1.25, 2.45],
    l2:      [2.70, 4.60],
    l3:      [4.85, 7.15],
    foot:    [7.35, 8.10],
    burst:   [8.70, 9.35],
    bleed:   [9.35, 10.85],
    hold:    [10.85, 12.55],
    collapse:[12.55, 13.20]
  };

  function lerp(a, b, u) { return a + (b - a) * u; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function span(t, p) { return clamp01((t - p[0]) / (p[1] - p[0])); }
  function easeOut(u) { return 1 - Math.pow(1 - u, 3); }
  function mix(c1, c2, u) {
    return [Math.round(lerp(c1[0],c2[0],u)), Math.round(lerp(c1[1],c2[1],u)), Math.round(lerp(c1[2],c2[2],u))];
  }
  function rgb(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (a === undefined ? 1 : a) + ")"; }

  /* Deterministic noise: the same frame always glitches the same way, so a
     re-record is identical and a scrub back looks right. Kept in int32 with
     imul throughout: the obvious n*n*15731 formulation runs past 2^53 once
     the frame counter grows, loses precision, and quietly stops returning
     uniform values. */
  function hash(n) {
    n = n | 0;
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
    n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
    n ^= n >>> 15;
    return (n >>> 0) / 4294967296;
  }

  var out = outCanvas;
  var octx = out.getContext("2d", { alpha: false });
  var buf = document.createElement("canvas");
  buf.width = BUF_W; buf.height = BUF_H;
  var bctx = buf.getContext("2d", { alpha: false, willReadFrequently: true });
  var mix2 = document.createElement("canvas");
  mix2.width = BUF_W; mix2.height = BUF_H;
  var mctx = mix2.getContext("2d", { alpha: false, willReadFrequently: true });

  /* Sized so the glyph advance matches the 8px cell. */
  var FONT = '13px "DejaVu Sans Mono","Liberation Mono",monospace';

  function cell(col, row) { return { x: col * CW, y: PAD_Y + row * CH }; }

  function drawText(col, row, str, color, revealed) {
    var n = revealed === undefined ? str.length : revealed;
    bctx.fillStyle = rgb(color);
    bctx.font = FONT;
    bctx.textBaseline = "alphabetic";
    for (var i = 0; i < n && i < str.length; i++) {
      var ch = str[i];
      if (ch === " ") continue;
      var p = cell(col + i, row);
      // nudge down inside the 16px cell so the baseline sits where a
      // text-mode glyph would
      bctx.fillText(ch, p.x, p.y + 12);
    }
  }

  function centreCol(str) { return Math.floor((COLS - str.length) / 2); }

  /* Typing that reveals whole characters, never a fraction of one. */
  function typed(t, p, str) {
    var u = span(t, p);
    return Math.floor(u * str.length + 0.0001);
  }

  /* ------------------------------------------------------------ the page --
     Everything that is "the screen" before any CRT damage is applied. */
  function drawScreen(t) {
    var greenU = span(t, T.bleed);
    var bg = mix(BLUE, GREEN, easeOut(greenU));

    // the fill wipes in from the centre as the tube comes up
    bctx.fillStyle = "#000";
    bctx.fillRect(0, 0, BUF_W, BUF_H);

    var fillU = span(t, T.fill);
    if (fillU <= 0) return bg;
    var fh = easeOut(fillU) * BUF_H;
    bctx.fillStyle = rgb(bg);
    bctx.fillRect(0, (BUF_H - fh) / 2, BUF_W, fh);

    if (t < T.header[0]) return bg;

    var ink = WHITE;

    // header box: inverted, the way the real one is
    var hu = span(t, T.header);
    if (hu > 0) {
      var hc = centreCol(HEAD);
      var hp = cell(hc, 1);
      bctx.fillStyle = rgb(mix(bg, GREY, hu));
      bctx.fillRect(hp.x, hp.y, HEAD.length * CW, CH);
      if (hu > 0.6) drawText(hc, 1, HEAD, bg);
    }

    drawText(4, 4, L1, ink, typed(t, T.l1, L1));
    drawText(4, 6, L2, ink, typed(t, T.l2, L2));
    drawText(4, 8, L3, ink, typed(t, T.l3, L3));

    // footer, with the cursor blinking only once the line is in
    if (t >= T.foot[0]) {
      var fn = typed(t, T.foot, FOOT);
      var blinkOn = Math.floor(t * 2) % 2 === 0;
      var show = FOOT;
      if (fn >= FOOT.length && !blinkOn) show = FOOT.slice(0, -1) + " ";
      drawText(centreCol(FOOT), 12, show, ink, fn >= FOOT.length ? show.length : fn);
    }

    return bg;
  }

  /* ----------------------------------------------------------- the tube --
     One pixel pass does slice displacement and the RGB split together, which
     is what gives the magenta/cyan fringing rather than a clean copy. */
  function composite(t, frame) {
    var src = bctx.getImageData(0, 0, BUF_W, BUF_H);
    var dst = mctx.createImageData(BUF_W, BUF_H);
    var s = src.data, d = dst.data;

    // how damaged the picture is right now
    var g = 0.10;
    g += 0.30 * span(t, T.l3) * (1 - span(t, T.foot));
    g += 1.00 * Math.pow(span(t, T.burst), 0.6) * (1 - span(t, T.bleed));
    g += 0.55 * span(t, T.bleed) * Math.pow(1 - span(t, T.hold), 2.0);
    g *= (1 - span(t, T.collapse));
    if (t < T.fill[1]) g = 0.85 * (1 - span(t, T.fill));

    var split = Math.round(g * 5);

    for (var y = 0; y < BUF_H; y++) {
      // bands of rows shear sideways together, like a torn frame
      var band = Math.floor(y / 7);
      var r1 = hash(band * 977 + frame * 131);
      var dx = 0;
      if (r1 > 1 - g * 0.5) dx = Math.round((hash(band * 31 + frame * 17) - 0.5) * 46 * g);

      for (var x = 0; x < BUF_W; x++) {
        var o = (y * BUF_W + x) * 4;
        function pick(ox, ch) {
          var sx = x - dx - ox;
          if (sx < 0) sx = 0; else if (sx >= BUF_W) sx = BUF_W - 1;
          return s[(y * BUF_W + sx) * 4 + ch];
        }
        d[o]     = pick(split, 0);
        d[o + 1] = pick(0, 1);
        d[o + 2] = pick(-split, 2);
        d[o + 3] = 255;
      }
    }
    mctx.putImageData(dst, 0, 0);
  }

  /* --------------------------------------------------------------- frame -- */
  function render(t) {
    t = Math.max(0, Math.min(DUR, t));
    var frame = Math.round(t * 30);

    var bg = drawScreen(t);
    composite(t, frame);

    octx.imageSmoothingEnabled = false;
    octx.fillStyle = "#000";
    octx.fillRect(0, 0, 1920, 1080);

    // the tube coming on: a bright line that opens vertically
    var onU = span(t, T.crtOn);
    var colU = span(t, T.collapse);
    var openness = t < T.fill[0] ? easeOut(onU) : 1 - easeOut(colU);

    if (openness <= 0.001) { drawVignette(0); return; }

    var h = 1080 * openness;
    var yTop = (1080 - h) / 2;

    octx.save();
    octx.translate(0, yTop);
    octx.scale(1, openness);
    octx.drawImage(mix2, 0, 0, BUF_W, BUF_H, 0, 0, 1920, 1080);
    octx.restore();

    // the hot line itself, while it is still opening or closing
    if (openness < 0.985) {
      var lw = 1 - openness;
      octx.fillStyle = "rgba(255,255,255," + (0.55 + 0.45 * lw) + ")";
      octx.fillRect(0, 540 - 2, 1920, 4);
    }

    // hard blocks of torn colour, the artefact that reads as "datamosh".
    // They decay fast across the hold so the green lands clean rather than
    // staying buried under noise.
    var blockAmt = Math.pow(span(t, T.burst), 0.5) * Math.pow(1 - span(t, T.hold), 2.4);
    if (blockAmt > 0.02) {
      for (var i = 0; i < 26; i++) {
        var r = hash(i * 61 + frame * 7);
        if (r > 1 - blockAmt * 0.75) {
          var bx = Math.floor(hash(i * 13 + frame * 3) * 1920);
          var by = Math.floor(hash(i * 29 + frame * 5) * 1080);
          var bw = Math.floor(hash(i * 7 + frame * 11) * 260) + 24;
          var bh = Math.floor(hash(i * 97 + frame) * 26) + 6;
          var tint = hash(i * 5 + frame * 2);
          octx.fillStyle = tint > 0.62 ? "rgba(255,0,170,.82)"
                        : tint > 0.3  ? "rgba(0,230,255,.72)"
                                      : "rgba(255,255,255,.5)";
          octx.fillRect(bx, by, bw, bh);
        }
      }
    }

    // scanlines, then a soft vignette: a flat field bands badly otherwise
    octx.fillStyle = "rgba(0,0,0,.26)";
    for (var sy = 0; sy < 1080; sy += 3) octx.fillRect(0, sy, 1920, 1);

    // whole-frame brightness flicker
    var fl = 0.055 * (hash(frame * 977) - 0.5);
    if (t < T.fill[1]) fl += 0.25 * (hash(frame * 31) - 0.5);
    if (fl > 0) { octx.fillStyle = "rgba(255,255,255," + fl + ")"; octx.fillRect(0,0,1920,1080); }
    else { octx.fillStyle = "rgba(0,0,0," + (-fl) + ")"; octx.fillRect(0,0,1920,1080); }

    drawVignette(1);
  }

  var vg = null;
  function drawVignette() {
    if (!vg) {
      vg = octx.createRadialGradient(960, 540, 620, 960, 540, 1320);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,.42)");
    }
    octx.fillStyle = vg;
    octx.fillRect(0, 0, 1920, 1080);
  }

  
    return {
      render: render,
      duration: DUR,
      /* The colour the screen is emitting at t, so a composite can light the
         room with it and follow the blue-to-green turn. */
      screenColorAt: function (t) {
        var u = easeOut(span(Math.max(0, Math.min(DUR, t)), T.bleed));
        var c = mix(BLUE, GREEN, u);
        var on = t < T.fill[0] ? span(t, T.crtOn) : 1 - easeOut(span(t, T.collapse));
        return { rgb: c, intensity: Math.max(0, Math.min(1, on)) };
      }
    };
  }
})(window);
