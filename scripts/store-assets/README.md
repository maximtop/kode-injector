# Store assets

Generator of the screenshots and promo tiles in `assets/store/`.

```sh
pnpm store:capture # build Chrome and capture its UI into build/store-assets/
pnpm store:render  # render assets.html into assets/store/
```

Run both headless commands on macOS, so that system fonts match. Playwright's Chromium is required
(`pnpm exec playwright install chromium`).

- `assets.html` holds one `.frame` per asset. Captions are plain HTML text. The browser toolbar and the code
  editor on slide 3 are drawn; extension screens and the injected page are captures.
- `demo/` holds the demo shop page and the two files injected into it.
- `capture.ts` creates `/Users/Shared/code` for the demo rule files and removes it afterwards. It stops if the
  folder already exists.

Captions and layout changes need only `pnpm store:render` after one capture. Run `pnpm store:capture` again
when the extension UI changes.
