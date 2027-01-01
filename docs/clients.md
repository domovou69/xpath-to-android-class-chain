# Clients: the calls the scanner reads and writes

Read in the sources of the latest releases on 2026-12-19, WebdriverIO on 2027-01-01, at their tags. Rewriting lives in
[lib/strategy.js](../lib/strategy.js), the list of calls that use one element in [lib/context.js](../lib/context.js).

| Client | Checked | Works from | Class chain |
| --- | --- | --- | --- |
| java-client (Java, Kotlin) | 11.1.0 (12.0.0 is in beta) | 11.1.0 | `AppiumBy.androidClassChain(String)`; `androidClassChain` on `@AndroidFindBy` and `@AndroidBy` |
| Appium-Python-Client | 6.7.11 | 6.2.0 | `AppiumBy.ANDROID_CLASS_CHAIN`, the string `'-android class chain'` |
| ruby_lib_core | 14.5.1 | 14.3.0 | `:android_class_chain` |
| .NET | 9.1.0 | not released | reported only |
| WebdriverIO (JavaScript, TypeScript) | 10.3.0 | 10.3.0 | the prefix `-android class chain:` in the selector string |

## What is rewritten

| Source | Result |
| --- | --- |
| `AppiumBy.xpath(…)`, `By.xpath(…)`, `MobileBy.xpath(…)` | `AppiumBy.androidClassChain(…)`; with the full name `io.appium.java_client.AppiumBy` when the file does not import it |
| `@AndroidFindBy(xpath = …)`, `@AndroidBy(xpath = …)` | `androidClassChain = …` |
| `AppiumBy.XPATH`, `By.XPATH`, `MobileBy.XPATH` | `AppiumBy.ANDROID_CLASS_CHAIN`; the string `'-android class chain'` when the file does not import `AppiumBy` |
| `"xpath"` in `find_element(s)`, in an expected condition, in a pair `("xpath", "…")` | the strategy string |
| `$('//…')`, `$$('//…')`, also on `driver`, `browser` or an element | `$('-android class chain:…')`; only the string changes |
| `findElement('xpath', '…')`, `findElements('xpath', '…')` in JavaScript | the strategy string, without the prefix in the selector |
| `:xpath, "…"`; `xpath:` and `:xpath =>` in `find_element(s)` | `:android_class_chain`, `android_class_chain:` |

`MobileBy` is gone from all three clients. A file that still imports it needs that import removed with the client upgrade;
the rewritten calls do not use it. `findElementByXPath`, `find_element_by_xpath` and Selenium's `@FindBy` have no class
chain form: reported.

In JavaScript and TypeScript everything else is only reported: a constant, `return '//…'`, `$(cond ? '//…' : '//…')`,
`By.xpath(…)`, `{ xpath: '…' }`, `{ strategy: 'xpath', selector: '…' }`, helpers such as `AndroidSelector.by().xpath(…)`.

## Facts the scanner relies on

- `find_element` passes an unknown strategy string on as it is (Selenium 4.55.0, `locator_converter.py`), so the string
  form works in Python.
- Several `@AndroidFindBy` on one field, and `@AndroidFindBys`, are searched one inside the other with `findElements`
  (`DefaultElementByBuilder.buildMobileBy`, `ByChained`). `@AndroidFindAll` and `ALL_POSSIBLE` are not.
- Expected conditions that call `findElement` once: `ExpectedConditions.java` and `expected_conditions.py` of Selenium
  4.55.0.

WebdriverIO 10.3.0:

- `findStrategy.ts` takes the strategy from the prefix and the rest with `(.+)`, so a selector ends at a line break. The
  converter writes a line break of the XPath as an escape of the class chain; a raw one would be blocked.
- **10.2.0 and older do not know the prefix.** They send the whole string as a CSS selector and the driver answers
  `invalid selector: Invalid CSS selector '-android class chain:…'`. `findElement('-android class chain', '…')` works there.
- `$` is strict by default: it looks for all matches and throws on a second one. It counts as `findElement`. A close class
  chain finds the same elements or fewer, so a `$` that passes with the XPath finds the same element. The reverse is not
  true: `$('//LinearLayout/TextView[1]')` throws when several parents match, its class chain returns the first one.
- A search from an element (`container.$`, `$('…').$`, `this.getRow(i).$`) is close, also when the tool cannot tell whether
  the receiver is an element. `this.$` counts as unknown: in a command added with `addCommand` it is the element.

Checked on the emulator on 2027-01-01 with the released packages, Appium 4.2.0 and driver 10.13.4: 28 calls, rewritten by
the scanner, next to their XPath. With 10.3.0, 24 gave the same result, 2 the same error (no match, strict mode), and 2
differed as described: the strict `[1]` above, and a search from an element that matches itself. With 10.2.0 the
prefix form fails with the error above.
