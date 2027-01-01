---
title: "XPath to Android class chain: rewrite your Appium locators with one command"
published: false
description: "A converter for Appium Android tests: 87 % of 1645 public XPath locators converted, 0 wrong on an emulator."
tags: android, appium, testing, automation
# cover_image: upload img/cover.png (1000×420) in the dev.to editor
---

<!--
Repo copy (the source).
Numbers come from: docs/results.md. Commands and the example: run with xpath-to-android-class-chain 2.1.0 from npm.
Deprecation: https://developer.android.com/training/testing/other-components/ui-automator-legacy and
appium-uiautomator2-driver docs/guides/migrating-from-uiscrollable.md.
-->

If your Appium tests for Android use XPath, you can now move most of those locators to `-android class chain` with a
tool instead of by hand.

## Why now

The usual faster replacement for XPath on Android was `UiSelector`. Google's
[UI Automator page](https://developer.android.com/training/testing/other-components/ui-automator-legacy) says that
`UiSelector` and `UiScrollable` are being deprecated in a future release. The UiAutomator2 driver docs say Google
plans to remove them, and
[recommend predicate string and class chain](https://github.com/appium/appium-uiautomator2-driver/blob/master/docs/guides/migrating-from-uiscrollable.md#replacing-uiselector-lookups)
instead of XPath. Predicate string is enough for an element's own attributes. Class chain can also express relations:
parents, children and siblings.

## Before and after

[xpath-to-android-class-chain](https://github.com/domovou69/xpath-to-android-class-chain) rewrites the call and the
string together:

```diff
- driver.findElement(AppiumBy.xpath("//android.widget.Button[@text='OK']"))
+ driver.findElement(AppiumBy.androidClassChain("**/android.widget.Button[`text == 'OK'`]"))
```

## Run it

You need Node.js 24 or newer.

```sh
npx xpath-to-android-class-chain ./tests                   # show the changes, write nothing
npx xpath-to-android-class-chain ./tests --write           # save the exact ones; use a clean git tree
npx xpath-to-android-class-chain ./tests --write --loose   # save the close ones too; read their warnings first
```

It rewrites Java, Kotlin, Python, Ruby, JavaScript and TypeScript. C# and data files are only reported. A locator that
has no class chain with the same result is left as it is, with the reason.

## What was checked

For each conversion an Android 16 emulator ran the XPath and the class chain on the same generated screen, and the
elements and their order were compared. The locators came from 20 public projects.

- **0 wrong** among 1403 different XPaths that the tool converts. Each gave the same elements, or differed only in the
  way its warning says.
- **87 % converted**: 1437 of 1645 Android XPaths, 1333 of them exact.
- **Faster, but not everywhere.** Where 60 to 540 elements match, `findElement` took 11–14 ms instead of 242–329 ms for
  6 of 7 locators. For a single match the gain is small or none, `findElements` is about as fast as with XPath, and
  some positional and sibling forms are slower.

Details and raw numbers: [results](https://github.com/domovou69/xpath-to-android-class-chain/blob/main/docs/results.md).

## Before you run it

- **Toasts.** Class chain does not search toasts. `//*[@text="Saved"]` is converted, and finds nothing if "Saved" is a
  toast. Keep XPath there.
- **Close locators.** They have a class chain that can behave differently, and the warning says how. They are written
  only with `--loose`.
- **Versions.** Class chain needs appium-uiautomator2-driver 10.1.0 or newer. Rewritten code also needs a client that
  supports it: java-client 11.1.0, Appium-Python-Client 6.2.0, ruby_lib_core 14.3.0 or WebdriverIO 10.3.0, or newer.
- Only Android 16 on an emulator was checked, not physical phones.

## Links

- [Repository](https://github.com/domovou69/xpath-to-android-class-chain) and
  [npm package](https://www.npmjs.com/package/xpath-to-android-class-chain)
- [Playground](https://domovou69.github.io/xpath-to-android-class-chain/): paste an XPath and see the class chain in
  the browser
- Appium docs:
  [Class Chain Locator Strategy](https://github.com/appium/appium-uiautomator2-driver/blob/master/docs/guides/android-class-chain.md)

If a locator behaves differently on your setup,
[open an issue](https://github.com/domovou69/xpath-to-android-class-chain/issues).
