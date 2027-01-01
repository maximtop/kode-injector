# Store assets

Generator of the screenshots and promo tiles in `assets/store/`.

```sh
pnpm store:capture # build the extension for Chrome and capture its UI into build/store-assets/
pnpm store:render  # render assets.html into assets/store/
```

Run both headless commands on macOS, so that system fonts match. Playwright's Chromium is required
(`pnpm exec playwright install chromium`).

- `assets.html` holds one `.frame` per asset. Captions are plain HTML text. The browser toolbar and the code
  editor on slide 3 are drawn; extension screens and the injected page are captures.
- `demo/` holds the demo shop page and the two files injected into it. Slide 3 repeats the start of `demo/dark.css`
  as HTML, including the accent color in `.sw`, so change both places together.
- `capture.ts` creates `/Users/Shared/code` for the demo rule files and removes it afterwards. It stops if the
  folder already exists. After an interrupted run, delete the folder by hand.

Captions and layout changes need only `pnpm store:render` after one capture. Run `pnpm store:capture` again after:

- a change of the extension UI;
- an edit in `demo/`;
- a version bump, because the popup footer on slide 4 shows the version.
