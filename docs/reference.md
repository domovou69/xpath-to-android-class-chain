# Reference

## Command line

```
xpath-to-android-class-chain <file-or-folder> [flags]
```

| Flag | What it does |
| --- | --- |
| none | shows what would change, writes nothing |
| `--write` | saves the changes in place; run it on a clean git tree and read the diff |
| `--exact` | changes only exact locators; close ones are reported |
| `--json` | prints the report as JSON |
| `--help`, `--version` | the usage, the version |

One file or folder at a time. Exit code: 0 done, 1 wrong arguments, 2 some files could not be read or written (the others
are done, the report names the failed ones).

**Files read**

- Rewritten: `.java`, `.kt`, `.kts`, `.py`, `.rb`.
- Only reported: `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`, `.cs`, `.php`, `.groovy`, and data files
  (`.json`, `.yaml`, `.yml`, `.xml`, `.feature`, `.properties`, `.txt`).
- Folders never entered: `node_modules`, `.git`, `dist`, `build`, `target`, `.next`, `coverage`, `.cache`, `.gradle`, `venv`,
  `.venv`, `site-packages`, `Pods`. Symbolic links inside a folder are not followed.
- A file that is not valid UTF-8 is not touched and is listed under "not processed".

## The report

```
LoginTest.java
  8  close
    - AppiumBy.xpath  //android.widget.LinearLayout/android.widget.TextView[1]
    + AppiumBy.androidClassChain  "**/android.widget.TextView/..[`class == 'android.widget.LinearLayout'`]/android.widget.TextView[1]"
    warning: findElements returns one element; the XPath returns the first one of every parent
  10  skip
    //android.widget.LinearLayout/android.widget.TextView[last()]
    reason: the last child of every parent has no class chain
```

| Outcome | Meaning | With `--write` |
| --- | --- | --- |
| exact | the same elements in the same order | rewritten |
| close | the warning says what can differ | rewritten, unless `--exact` |
| exact or close, "not changed" | there is a class chain, but the place cannot be rewritten; the reason says why | left alone |
| skip | no class chain finds the same elements | left alone |

The outcome is about the call. Many differences exist only for `findElements`, so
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
and the results are not sorted into document order. The longer form makes up for that; where it cannot, the outcome is close or skip.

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

`--json` prints one object:

| Field | Value |
| --- | --- |
| `mode` | `preview` or `write` |
| `summary` | `exact` and `close`: changed (or would be); `report`: class chain only in the report; `skip` |
| `files` | number of files read |
| `records` | one object for each locator, below |
| `errors` | `{ file, error }` for each file that was not processed |

| Field of a record | Value |
| --- | --- |
| `file`, `line`, `xpath` | where it is; the string as written in the source |
| `outcome` | `exact`, `close` or `skip` |
| `action` | `change`, `report` (there is a class chain, the file is left alone) or `skip` |
| `classChain`, `warnings` | for exact and close |
| `reason` | for `skip` and `report` |
| `hint` | when the locator may be a toast |
| `strategy`, `call` | the XPath call and the search it is used in, when known |
| `newStrategy`, `newText` | what is written, for `change` |

## Library

```js
const { convert, scanText, scanPath } = require('xpath-to-android-class-chain');
```

**`convert(xpath, options)`** converts one XPath:

```js
convert('//android.widget.Button[1]');
// { outcome: 'close', locator: '**/android.widget.Button[1]', findElement: true,
//   warnings: ['findElements returns one element; the XPath returns the first one of every parent'] }
convert('//android.widget.TextView[last()]');
// { outcome: 'skip', reason: 'the last child of every parent has no class chain' }
```

`findElement: true` means the first element is right even when the outcome is close. For a search from an element pass
`{ start: true }`, or its class name when you know it: `{ start: 'android.widget.LinearLayout' }`.

**`scanText(content, extension, options)`** returns `{ records, output }` for a source text (`extension` with the dot:
`'.java'`); `output` is the new text.

**`scanPath(path, options)`** returns `{ files, records, errors }`. It writes only with `{ write: true }`.

Both take `{ exact: true }`, the same as `--exact`.
