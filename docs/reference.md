# Reference

## Command line

```
xpath-to-android-class-chain <file-or-folder> [flags]
```

| Flag | What it does |
| --- | --- |
| none | shows what would change, writes nothing; only exact locators would be changed |
| `--write` | saves the changes in place; run it on a clean git tree and read the diff |
| `--loose` | also changes the close locators |
| `--json` | prints the report as JSON, to stdout |
| `--help`, `--version` | the usage, the version |

One file or folder at a time. Exit code: 0 done, 1 wrong arguments, 2 some files could not be read or written (the others
are done, the report names the failed ones).

**Files read**

- Rewritten: `.java`, `.kt`, `.kts`, `.py`, `.rb`, and for WebdriverIO `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`,
  `.tsx`.
- Only reported: `.cs`, `.php`, `.groovy`, and data files
  (`.json`, `.yaml`, `.yml`, `.xml`, `.feature`, `.properties`, `.txt`).
- Folders never entered: `node_modules`, `.git`, `dist`, `build`, `target`, `.next`, `coverage`, `.cache`, `.gradle`, `venv`,
  `.venv`, `site-packages`, `Pods`. Symbolic links inside a folder are not followed.
- A file that is not valid UTF-8 is not touched and is listed under "not processed".

## The report

```
LoginTest.java
  8  close, would change
    - AppiumBy.xpath  //android.widget.LinearLayout/android.widget.TextView[1]
    + AppiumBy.androidClassChain  "**/android.widget.TextView/..[`class == 'android.widget.LinearLayout'`]/android.widget.TextView[1]"
    warning: findElements returns one element; the XPath returns the first one of every parent
  10  unsupported
    //android.widget.LinearLayout/android.widget.TextView[last()]
    reason: the last child of every parent has no class chain
```

| Status | Meaning | With `--write` |
| --- | --- | --- |
| exact | the same elements in the same order | rewritten |
| close | the warning says what can differ | rewritten with `--loose`; without it `needs-loose` |
| exact or close, "not changed" | there is a class chain, but the place cannot be rewritten; the `blocked` code says why | left alone |
| unsupported | no class chain finds the same elements; the reason says why | left alone |
| ignored | not an Android XPath locator, such as an iOS one | left alone; not counted in the percentages |

A locator that is exact or close and not rewritten has one `blocked` code:

| Code | Why |
| --- | --- |
| `needs-loose` | the locator is close and `--loose` is off; given only when nothing else blocks it |
| `no-call` | no XPath call around the string: a constant, a data file |
| `call-not-supported` | the call has no class chain form, such as `@FindBy(xpath = …)` or `findElementByXPath`, or the string is only a part of its argument |
| `client-not-supported` | the language or client has no class chain call (C#, PHP, Groovy) |
| `string-not-writable` | the class chain cannot be written in this string: format arguments, the kind of string |

The status is about the call. Many differences exist only for `findElements`, so
`//android.widget.LinearLayout/android.widget.TextView` is exact inside `findElement(…)` and close inside `findElements(…)`,
in a constant, or in a call the tool does not know.

### Warnings

| Warning | What to check |
| --- | --- |
| findElements returns one element; the XPath returns the first one of every parent | the test counts or loops over the elements |
| findElements may return the elements in another order when the parents are nested in each other | the test uses an index in the list |
| … the order can differ, the first element too | `findElement` as well, when several elements match the step before the axis or containers are nested |
| the search starts from an element … the class chain never does | `element.findElement(…)` where the element itself could match |

## What converts to what

Class names are shortened here (`Button` for `android.widget.Button`); the tool needs and writes full ones.

| XPath | Class chain | Outcome |
| --- | --- | --- |
| `//*[@resource-id="com.app:id/ok"]` | ``**/*[`resource-id == 'com.app:id/ok'`]`` | exact |
| `//*[contains(@text,"Tot")]` | ``**/*[`text CONTAINS 'Tot'`]`` | exact |
| `//*[starts-with(@text,"Tot")]` | ``**/*[`text BEGINSWITH 'Tot'`]`` | exact |
| `//*[@clickable="true" and @enabled="true"]` | ``**/*[`clickable == true AND enabled == true`]`` | exact |
| `//ScrollView//Button` | `**/ScrollView/**/Button` | exact |
| `(//Button)[2]`, `(//Button)[last()]` | `**/Button[2]`, `**/Button[-1]` | exact |
| `//LinearLayout[.//TextView[@text="A"]]` | ``**/LinearLayout[$class == 'TextView' AND text == 'A'$]`` | exact |
| `//TextView[@text="A"]/..` | ``**/*/TextView[`text == 'A'`]/..`` | exact |
| `//Button \| //ImageButton` | ``**/*[`class IN {'Button', 'ImageButton'}`]`` | exact |
| `//Button[2]` | `**/Button/<Button[-1]/>Button[1]` | exact |
| `//Button[1]` | `**/Button[1]` | exact for `findElement`, close for `findElements` |
| `//TextView[@text="A"]/following-sibling::Switch` | ``**/Switch/<TextView[`text == 'A'`][-1]/>Switch`` | exact for `findElement`, close for `findElements` |
| `//TextView[@text="A"]/ancestor::LinearLayout[1]` | ``**/TextView[`text == 'A'`]/^LinearLayout[1]`` | close |

Why some chains are longer than the XPath: a position in a class chain counts all matches, not the children of one parent,
and the results are not sorted into document order. The longer form makes up for that; where it cannot, the status is close or unsupported.

Skipped, for example:

| XPath | Reason |
| --- | --- |
| `//LinearLayout/TextView[last()]` | the last child of every parent has no class chain |
| `//LinearLayout/TextView[1]/View` | the first child of every parent has no class chain when a step follows it |
| `//TextView[@text="A"]/following::Button` | the following axis has no class chain |
| `//TextView[position()<3]` | a range of positions: a class chain position is one number |
| `//TextView/@text` | the result is not an element |
| `//android.widget.Toast` | a class chain does not search toasts |

WebView content, iOS locators and drivers with non-default settings are out of scope.

## JSON

`--json` prints the report of [contract/report.schema.json](../contract/report.schema.json); the rules in words are in
[contract/README.md](../contract/README.md). The three converters (this one, xpath-to-uiselector, xpath-to-class-chain)
give the same format.

| Field | Value |
| --- | --- |
| `format`, `tool`, `version` | `1`, `xpath-to-android-class-chain`, the version of the package |
| `mode` | `preview` or `write` |
| `options` | `{ loose }` |
| `files` | number of files read |
| `summary` | `exact`, `close`, `unsupported`, `ignored`; `edits`: written (or would be); `blocked`: not written. `edits + blocked = exact + close` |
| `records` | one object for each locator, below |
| `errors` | `{ file, error }` for each file that was not processed |

| Field of a record | Value |
| --- | --- |
| `file`, `line`, `xpath` | where it is; the string as written in the source |
| `status` | `exact`, `close`, `unsupported` or `ignored` |
| `strategy`, `locator`, `warnings` | for exact and close: `-android class chain`, the plain class chain, the warnings |
| `reason` | `{ code, message }` for unsupported and ignored. Codes: `no-equivalent`, `invalid-xpath`, `unreadable-string`; `other-platform` |
| `edit` | for exact and close that are written: `string` is the new literal with its quotes, `call` is `{ from, to }`, absent for `$('…')` of WebdriverIO, where the strategy is a prefix in the string |
| `blocked` | `{ code, message }` for exact and close that are not written (the table above) |
| `call` | the search the XPath is used in (`findElement`, `findElements`), when known |
| `hint` | when the locator may be a toast |

## Library

```js
const { convert, scanText, scanPath } = require('xpath-to-android-class-chain');
```

**`convert(xpath, options)`** converts one XPath:

```js
convert('//android.widget.Button[1]');
// { status: 'close', strategy: '-android class chain', locator: '**/android.widget.Button[1]',
//   warnings: ['findElements returns one element; the XPath returns the first one of every parent'],
//   findElement: true }
convert('//android.widget.TextView[last()]');
// { status: 'unsupported',
//   reason: { code: 'no-equivalent', message: 'the last child of every parent has no class chain' } }
```

A text that is not an Android XPath gives `{ status: 'ignored', reason }` with the code `already-converted` (a class
chain), `not-xpath` (`id=foo`, a resource id, a UiSelector) or `other-platform` (an iOS locator).

`findElement: true` means the first element is right even when the status is close. For a search from an element pass
`{ start: true }`, or its class name when you know it: `{ start: 'android.widget.LinearLayout' }`.

**`scanText(content, extension, options)`** returns `{ records, output }` for a source text (`extension` with the dot:
`'.java'`); `output` is the new text. `options.file` is the name in the records (default `input` and the extension).

**`scanPath(path, options)`** returns the report described under JSON. It writes only with `{ write: true }`.

Both take `{ loose: true }`, the same as `--loose`: close locators are changed too.
