# You're the interviewer: Checkfirst

A copy of the Pagelove game (`../friction-quest`, still live there and untouched), adapted for the Product Builder role at Checkfirst.

All story text lives in `site/content.html`. Run `python3 dev/build.py` to write `docs/`, the files that go to GitHub Pages: it puts the story into `index.html` and `text.html`, so the pages work without JavaScript too.

- Each interview question is a section marked `data-stop`. Its answers are the `data-answer` blocks, shown in order.
- The last question is marked `data-final`: it has no rating.
- The map has four places. A fifth question needs a new point in `share` and `LAYOUT` in `game.js`.
- Analytics: `site/analytics.js` sends to its own Amplitude project, tagged `site: checkfirst`. Tracking stays off until `KEY` is filled in.

`python3 dev/serve.py` previews it on http://127.0.0.1:3018.
