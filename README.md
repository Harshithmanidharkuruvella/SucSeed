# Control layer site

One-page site for the investment memo. Three.js, GSAP, Lenis and custom GLSL shaders, built with Vite.

    npm install
    npm run dev      # work on it
    npm run build    # finished site goes to dist/

- Text: `index.html` (replace `Harshith Manidhar Kuruvella`)
- Colours and layout: `src/style.css`
- 3D thread scene and shaders: `src/threads.js`
- Returns dots: `src/futures.js`; returns formula: `model()` in `src/main.js`
- Deck download: `public/deck.pdf`

## Voice tour

- Words, scroll targets and actions: `voice/script.json`
- To use your own voice, read `voice/script.md` aloud, one file per section, and save the files in
  `voice/my-recordings/` (for example `01-opening.m4a`). Then run `npm run voice`. Needs ffmpeg.
- Sections without a recording use Kokoro, an open AI voice that runs on this computer. Set it up with
  `npm install` inside `voice/kokoro`; the first run downloads the model (about 310 MB). Pick a voice
  with `VOICE=am_michael npm run voice`. Once all are recorded, remove the "AI voice" line in the sources at the bottom of `index.html`.

## Live site

https://harshithmanidharkuruvella.github.io/SucSeed/ is served from the `gh-pages` branch, which holds
the contents of `dist/`. After a change, run `npm run build` and push the new `dist/` to that branch.
