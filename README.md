# xpath-to-android-class-chain

[![CI](https://github.com/domovou69/xpath-to-android-class-chain/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/domovou69/xpath-to-android-class-chain/actions/workflows/test.yml)
[![npm](https://img.shields.io/npm/v/xpath-to-android-class-chain)](https://www.npmjs.com/package/xpath-to-android-class-chain)

Rewrites Appium XPath locators in Android tests as UiAutomator2 class chains (`-android class chain`), the call and the
string together. A locator with no class chain that finds the same elements is left alone, with the reason.

## Try it

**Online:** [the playground](https://domovou69.github.io/xpath-to-android-class-chain/) converts a pasted XPath in the browser ([how it works](docs/playground.md)).

```sh
# show the changes, write nothing
npx xpath-to-android-class-chain ./tests

# save the exact ones in place; run it on a clean git tree
npx xpath-to-android-class-chain ./tests --write

# save the close ones too; read their warnings first
npx xpath-to-android-class-chain ./tests --write --loose
```

```diff
- driver.findElement(AppiumBy.xpath("//android.widget.Button[@text='OK']"))
+ driver.findElement(AppiumBy.androidClassChain("**/android.widget.Button[`text == 'OK'`]"))
```

Every locator is reported as:

- **exact**: the class chain finds the same elements in the same order;
- **close**: there is a class chain, with a warning that says what can differ; written only with `--loose`;
- **unsupported**: left as it is, with the reason;
- **ignored**: not an Android XPath locator (an iOS one, for example); left out of the percentages.

| Language                               | What happens                  | Client                              |
| -------------------------------------- | ----------------------------- | ----------------------------------- |
| Java, Kotlin                           | rewritten                     | java-client 11.1.0 or newer         |
| Python                                 | rewritten                     | Appium-Python-Client 6.2.0 or newer |
| Ruby                                   | rewritten                     | ruby_lib_core 14.3.0 or newer       |
| C#, JavaScript, TypeScript, data files | reported with the class chain | no client support yet               |

## How well it works

- **0 wrong** among the 1403 different XPaths from 20 public projects that it converts. Each was compared with its class
  chain on an emulator, on generated screens: the same elements, or the difference its warning names.
- **87 % converted**: 1437 of the 1645 Android XPaths in those projects, 1333 of them exact.
- **Speed**: where 60 or more elements match, `findElement` took 11–14 ms instead of 242–329 ms for 6 of 7 locators. For a
  single match and for `findElements` both are about equally fast; some positional forms are slower.

The numbers, how they were measured and what they do not show: [docs/results.md](docs/results.md).

## Versions

Needs Node.js 24 or newer. Class chain needs appium-uiautomator2-driver 10.1.0 or newer. Checked with Appium 4.2.0 and driver 10.13.4 on an Android 16
(API 36) emulator. If a locator behaves differently on your setup, please
[open an issue](https://github.com/domovou69/xpath-to-android-class-chain/issues).

## Limits

- **Toasts.** Class chain does not search toasts. `//*[@text="Saved"]` is converted, and finds nothing when "Saved" is a
  toast. Keep XPath for toasts; the report adds a hint when a name near the locator contains "toast".
- **Locators in constants.** `By ROW = By.xpath(…)` is rewritten without knowing where `ROW` is used. Check the ones used in
  a search from an element, such as `row.findElement(CELL)`.
- **Web locators.** Point the tool at Android tests: `//*[@text="…"]` looks the same in a web test.

## As a library

```js
const { convert } = require("xpath-to-android-class-chain");

convert('//android.widget.Button[@text="OK"]').locator; // **/android.widget.Button[`text == 'OK'`]
```

## Documentation

- [Reference](docs/reference.md): flags, the report, what converts to what, the JSON format, the library
- [Results](docs/results.md): correctness, coverage, speed
- [Clients](docs/clients.md): which calls are rewritten in each language
- [Playground](docs/playground.md): the online page, how it is built and checked
- [Known issues](docs/known-issues.md)

Related: [xpath-to-uiselector](https://github.com/domovou69/xpath-to-uiselector) (the same for `UiSelector`),
[xpath-to-class-chain](https://github.com/domovou69/xpath-to-class-chain) (iOS).

MIT license.
