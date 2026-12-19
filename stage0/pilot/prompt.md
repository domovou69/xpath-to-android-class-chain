`input.json` in the current folder has 100 XPath locators from Android UI tests (Appium, UiAutomator2 driver). Convert each one to an Android class chain locator (`-android class chain`, UiAutomator2 driver 10.1.0 or newer) that finds the same elements. If a locator cannot be expressed as a class chain that finds the same elements, skip it and give the reason.

Write the result to `output.json` in the current folder: a JSON array with one entry per input `id`, either

```json
{ "id": "x001", "classchain": "**/android.widget.Button[`text == 'OK'`]" }
```

or

```json
{ "id": "x002", "skip": true, "reason": "..." }
```

Write each class chain as the full string passed to the `-android class chain` strategy. Every id must be present in the end.
