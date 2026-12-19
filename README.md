# xpath-to-android-class-chain

Rewrites Appium XPath locators in Android tests as UiAutomator2 class chains (`-android class chain`), the call and the
string together, and leaves alone the ones that have no class chain finding the same elements.

**In development, not on npm yet.** Status: [PLAN.md](PLAN.md).

```diff
- driver.findElement(AppiumBy.xpath("//android.widget.Button[@text='OK']"))
+ driver.findElement(AppiumBy.androidClassChain("**/android.widget.Button[`text == 'OK'`]"))
```

## Usage

```
node xpath-to-android-class-chain.js ./tests            # shows the changes, writes nothing
node xpath-to-android-class-chain.js ./tests --write    # saves them in place
```

`--exact` changes only exact locators, `--json` prints the report as JSON. Every locator is reported as:

- **exact**: the class chain finds the same elements in the same order;
- **close**: rewritten too, with a warning that says what can differ;
- **skip**: left as it is, with the reason.

| Language | What happens | Client |
| --- | --- | --- |
| Java, Kotlin | rewritten | java-client 11.1.0 or newer |
| Python | rewritten | Appium-Python-Client 6.2.0 or newer |
| Ruby | rewritten | ruby_lib_core 14.3.0 or newer |
| C#, JavaScript, TypeScript, data files | reported with the class chain | no client support yet |

Class chain needs appium-uiautomator2-driver 10.1.0 or newer. The project targets the latest Appium and driver:
[docs/environment.md](docs/environment.md). The calls: [docs/clients.md](docs/clients.md).

## Limits

- **Toasts.** Class chain does not search toasts. A locator with the class `android.widget.Toast` is skipped, but
  `//*[@text="Saved"]` is converted, and it finds nothing when "Saved" is a toast. The report adds a hint when a name near
  the locator contains "toast". Keep XPath for such locators.
- **Locators in constants.** `By ROW = By.xpath(…)` is rewritten without knowing where `ROW` is used: the warning says
  what differs for `findElements`, but a search from an element (`row.findElement(CELL)`) is not seen.
- **Web locators.** Point the tool at Android tests. Most web XPaths are skipped, but `//*[@text="…"]` looks the same.

Related: [xpath-to-uiselector](https://github.com/domovou69/xpath-to-uiselector) (the same for `UiSelector`),
[xpath-to-class-chain](https://github.com/domovou69/xpath-to-class-chain) (iOS).

MIT license.
