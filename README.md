# ajdroid270.github.io

My site: <https://ajdroid270.github.io>. A desk with things on it. Scroll and you walk along it. I started it in 2021 and finished it now.

Plain HTML, CSS and JavaScript, plus one built file for the 3D. No tracking, nothing loaded from anywhere else. Open `index.html` and it runs.

- `index.html`: all the words and all the drawings. It reads fine with JavaScript off.
- `style.css`: the look. A theme is five colours.
- `desk.js`: windows, themes, the raven's memory and the golem.
- `desk3d.js`: the 3D desk, built from `3d/`. It loads after the page does. Without WebGL, or with reduced motion on, you get the flat desk instead. The button in the top bar switches between the two.
- `404.html`: stands alone, because it can be served from any path.

In the 3D, the scroll position decides where everything comes to rest. The raven, the boats, the scenes and the camera get there in their own time, facing the way they go. `desk3d.js` also decides what shape the window is and writes it to `data-shape`; `style.css` reads the shape from there.

To change the 3D, edit `3d/` and rebuild. Commit `desk3d.js` too, because GitHub Pages serves it as it is.

```sh
cd 3d && npm ci && npm run build
```

To add a theme, add a line to `FILES` in `desk.js`. If its text contrast is under 4.5:1, the page refuses to wear it.

Fonts: [Rakkas](https://github.com/google/fonts/tree/main/ofl/rakkas) and [Familjen Grotesk](https://github.com/google/fonts/tree/main/ofl/familjengrotesk), cut down to Latin. Both are under the SIL Open Font License; the licences are in `fonts/`.

The 3D uses [three.js](https://github.com/mrdoob/three.js), under the MIT licence in `3d/LICENSE-three`. The models are code. There are no model files.
