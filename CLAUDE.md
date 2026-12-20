# Project rules

Converter of Appium XPath locators to Android class chain (`-android class chain`). The plan, its decisions and the
status of each stage are in [PLAN.md](PLAN.md).

## Skills in use

- `locator-converter:build` — stages 1–5: reference rows, oracle, converter, fuzz, scanner.
- `mobile-test-runs:android-emulator` — every run on the emulator.
- `publishing:npm-release`, `publishing:github-pages-playground` — stage 6.

## Parameters

- Target: the latest Appium, driver and server, pinned in [docs/environment.md](docs/environment.md). Not a cloud
  provider's image.
- Device: AVD `AOSP_API_36`, headless. Appium on port 4725 (4723 and 4724 belong to the sibling converters).
- Test app: LocatorLab in `audit/device/LocatorLab/`; screens are JSON sent at launch.
- Local-only values: `.env.local` (git-ignored).

## Project rules

- The device decides. A reference row or a driver doc is a hypothesis until a case has run on the pinned stack.
- Check a client call against the released client's source, not its `main` branch or its docs.
- iOS class chain knowledge does not carry over: Android has a parent axis and sibling axes; `[n]` is global on child and
  descendant steps, per element on axes. Results are not sorted into document order.
- `audit/feasibility/` is a record. Change it only to keep the scripts running.
- No script may read a neighbouring checkout.
- README.md will be the npm page: short; details go to `docs/`.

## Commands

- Test: `npm test`. Scanner fixtures after an intended change: `node test/scanner.test.js --update`, then read the diff.
- Appium: `npm run appium`.
