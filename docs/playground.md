# Playground

<https://domovou69.github.io/xpath-to-android-class-chain/>

Paste XPath locators, one per line. Each line shows the class chain, its accuracy (**exact**, **close** with the
warnings, or **unsupported** with the reason). The checkbox sets `start: true`: the search starts from an element, as in
`element.findElement(...)`.

- It runs the library's own `lib/converter.js` in your browser. `site/build.js` wraps it with `lib/xpath.js`,
  `lib/predicate.js` and `lib/strategy.js` into `bundle.js`; nothing is copied into the repository and nothing is sent anywhere.
- The scanner and the CLI use the file system and are not on the page.
- `site/check.js` (run by `npm test` and before each deploy) compares the bundle and the page's result model with the
  library on every S case, with and without `start`.
- The page is built by `.github/workflows/pages.yml` on every push to `main`. The package on npm does not contain
  `site/`.
- A line is one XPath: an XPath with a line break inside a string literal is split into two (see
  [known issues](known-issues.md)).
