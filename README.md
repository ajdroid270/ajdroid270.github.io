# ajdroid270.github.io

My site: <https://ajdroid270.github.io>. A desk with things on it. Scroll and you walk along it. I started it in 2021 and finished it now.

Plain HTML, CSS and JavaScript, plus one built file for the 3D. No tracking, nothing loaded from anywhere else. Open `index.html` and it runs, flat; the 3D needs a web server, because browsers do not read models from a disk.

- `index.html`: all the words and all the drawings. It reads fine with JavaScript off.
- `style.css`: the look. A theme is five colours.
- `palette.js`: themes, the contrast rule, and the sums behind the Random button. No page in it.
- `desk.js`: the walk. Where the camera stands, how big things are (in centimetres, one table), the words, the paint, the raven's memory, and the flat desk.
- `desk3d.js`: the room, built from `3d/`. It loads after the page does. Without WebGL, or with reduced motion on, you get the flat desk instead. The button in the top bar presses one into the other.
- `models/`: the things, one file each. `art.js`: the second act of the drawings.
- `alterego/`: two plain pages about the AlterEgo app, one of them its privacy policy. They use no script.
- `404.html`: stands alone, because it can be served from any path.

## A new theme

Add a line to `FILES` in `palette.js`:

```js
"first-frost.json": ["#101418", "#f0e8d8", "#1c2228", "#88b0a0", "#705848"],
```

Wall, ink, paper, accent, second. A suggestion that comes in as an issue has its line ready to copy. If the text contrast is under 4.5:1, the page refuses to wear it.

## The 3D

Edit `3d/` and rebuild. Commit `desk3d.js` too, because GitHub Pages serves it as it is.

```sh
cd 3d && npm ci && npm run build
```

The models are made by `3d/forge/`: my own are sculpted in code, the found ones are cut down there, and everything gets the same materials. `node forge/make.mjs mask` makes one again (the ones with found parts need those files in `FOUND`). After changing a model, `node forge/flat.mjs` draws the flat desk again from the new shape.

Who made what I did not make is in [CREDITS.md](CREDITS.md).
