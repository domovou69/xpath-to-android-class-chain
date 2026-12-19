# Clients: the calls the scanner reads and writes

Read in the sources of the latest releases on 2026-12-19, at their tags. Rewriting lives in
[lib/strategy.js](../lib/strategy.js), the list of calls that use one element in [lib/context.js](../lib/context.js).

| Client | Checked | Works from | Class chain |
| --- | --- | --- | --- |
| java-client (Java, Kotlin) | 11.1.0 (12.0.0 is in beta) | 11.1.0 | `AppiumBy.androidClassChain(String)`; `androidClassChain` on `@AndroidFindBy` and `@AndroidBy` |
| Appium-Python-Client | 6.7.11 | 6.2.0 | `AppiumBy.ANDROID_CLASS_CHAIN`, the string `'-android class chain'` |
| ruby_lib_core | 14.5.1 | 14.3.0 | `:android_class_chain` |
| .NET | 9.1.0 | not released | reported only |
| WebdriverIO | 10.2.0 | no prefix | reported only |

## What is rewritten

| Source | Result |
| --- | --- |
| `AppiumBy.xpath(…)`, `By.xpath(…)`, `MobileBy.xpath(…)` | `AppiumBy.androidClassChain(…)`; with the full name `io.appium.java_client.AppiumBy` when the file does not import it |
| `@AndroidFindBy(xpath = …)`, `@AndroidBy(xpath = …)` | `androidClassChain = …` |
| `AppiumBy.XPATH`, `By.XPATH`, `MobileBy.XPATH` | `AppiumBy.ANDROID_CLASS_CHAIN`; the string `'-android class chain'` when the file does not import `AppiumBy` |
| `"xpath"` in `find_element(s)`, in an expected condition, in a pair `("xpath", "…")` | the strategy string |
| `:xpath, "…"`; `xpath:` and `:xpath =>` in `find_element(s)` | `:android_class_chain`, `android_class_chain:` |

`MobileBy` is gone from all three clients. A file that still imports it needs that import removed with the client upgrade;
the rewritten calls do not use it. `findElementByXPath`, `find_element_by_xpath` and Selenium's `@FindBy` have no class
chain form: reported.

## Facts the scanner relies on

- `find_element` passes an unknown strategy string on as it is (Selenium 4.55.0, `locator_converter.py`), so the string
  form works in Python.
- Several `@AndroidFindBy` on one field, and `@AndroidFindBys`, are searched one inside the other with `findElements`
  (`DefaultElementByBuilder.buildMobileBy`, `ByChained`). `@AndroidFindAll` and `ALL_POSSIBLE` are not.
- Expected conditions that call `findElement` once: `ExpectedConditions.java` and `expected_conditions.py` of Selenium
  4.55.0.
