# xpath-to-android-class-chain

Converts Appium XPath locators in Android tests to UiAutomator2 class chain locators (`-android class chain`), and
skips the ones that have no class chain finding the same elements.

**In development:** the converter core works, the command line tool does not exist yet. Status: [PLAN.md](PLAN.md).

## Limits

- **Toasts.** Class chain does not search toasts. A locator with the class `android.widget.Toast` is skipped, but
  `//*[@text="Saved"]` is converted, and it finds nothing when "Saved" is a toast. Keep XPath for such locators.

Class chain needs appium-uiautomator2-driver 10.1.0 or newer. The project targets the latest Appium and driver:
[docs/environment.md](docs/environment.md).

Related: [xpath-to-uiselector](https://github.com/domovou69/xpath-to-uiselector) (the same for `UiSelector`),
[xpath-to-class-chain](https://github.com/domovou69/xpath-to-class-chain) (iOS).

MIT license.
