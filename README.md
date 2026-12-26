# ajdroid270.github.io

My site: <https://ajdroid270.github.io>. A desk with things on it. I started it in 2021 and finished it now.

Plain HTML, CSS and JavaScript. No build step, no dependencies, no tracking. Open `index.html` and it runs.

- `index.html`: all the words and all the drawings. It reads fine with JavaScript off.
- `style.css`: the look. A theme is five colours.
- `desk.js`: windows, themes, the raven's memory and the golem.
- `404.html`: stands alone, because it can be served from any path.

To add a theme, add a line to `FILES` in `desk.js`. If its text contrast is under 4.5:1, the page refuses to wear it.

Fonts: [Rakkas](https://github.com/google/fonts/tree/main/ofl/rakkas) and [Familjen Grotesk](https://github.com/google/fonts/tree/main/ofl/familjengrotesk), cut down to Latin. Both are under the SIL Open Font License; the licences are in `fonts/`.
