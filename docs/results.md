# Results

The edge cases were run again on 2027-01-01 on the latest stack: Appium 4.2.0, appium-uiautomator2-driver 10.13.4 (server
11.10.10). Every comparison gave the same result as before. The other device results are from 2026-12-20: Appium 4.1.0, driver
10.8.8 (server 11.7.14); the class chain code of the server has not changed since. All on an Android 16 (API 36) emulator. Details: [environment.md](environment.md). The raw results are in
[audit/device/results/](../audit/device/results/).

## Correctness

For each conversion the emulator runs the XPath and the class chain on the same screen; the elements and their order are
compared. A close form passes only when the difference is one its warning names.

| Check | What was compared | Result |
| --- | --- | --- |
| Edge cases | 211 hand-written cases: 155 exact, 18 close, 38 that must be skipped | all as expected |
| Real XPaths | 1403 different XPaths from public projects (1300 exact, 103 close) on generated screens, 8073 comparisons | 0 wrong |
| Wrong class chains on purpose | 1965 wrong variants of the 173 converted edge cases, to see whether the screens catch them | 1855 caught, 110 cannot be told apart, each [with a reason](../audit/device/survivors.js) |

In 4082 of the 8073 comparisons neither side found an element, which proves little. Each of the 1403 XPaths also has at
least one screen that does show its conversion is right.

## Coverage

The XPaths come from [20 public projects](../audit/corpus/sources.md).

| | Count | Share |
| --- | --- | --- |
| Android XPath strings | 1645 | 100 % |
| exact | 1333 | 81 % |
| close | 104 | 6 % |
| skipped | 208 | 13 % |

"Exact" here is for any call; inside `findElement` some of the close ones are exact too.

Running the tool over the source files of the same projects is a different count, because it includes iOS, web and other XPaths:

| Language | Found | Rewritten | Only reported | Skipped |
| --- | --- | --- | --- | --- |
| Java | 818 | 434 | 50 | 334 |
| Kotlin | 208 | 187 | 5 | 16 |
| Python | 1055 | 480 | 308 | 267 |
| JavaScript, TypeScript | 1343 | 1069 | 114 | 160 |
| C# | 210 | 0 | 208 | 2 |
| All | 3634 | 2170 | 685 | 779 |

Of the 2170, 83 are close. No file was damaged: each changed file parses as before, and a second run changes nothing. The
projects have no Ruby tests, so Ruby is checked only on the project's own test files.

## Scores

`node audit/score.js` gives them. Correct counts 1, close 0.5, wrong −1, missed 0; a right skip is not counted.

| Score | Value | Over |
| --- | --- | --- |
| S | 94.8 | the edge cases: 0 wrong, 0 missed |
| R | 96.3 | 1610 different real XPaths, 1404 of them convertible: 0 wrong, 1 missed |
| C | 87.4 | converted share of the 1645 strings |

S cannot reach 100: its 18 close forms count half by definition.

## Speed

Median of 3 passes for 17 locators on two large screens; raw numbers in
[speed-long.json](../audit/device/results/speed-long.json).

| Search | XPath | Class chain |
| --- | --- | --- |
| `findElement`, 60 to 540 elements match, 6 of 7 locators | 242–329 ms | 11–14 ms |
| `findElement`, the other 11 locators | 255–319 ms | 212–296 ms |
| `findElements`, 14 locators | 253–347 ms | 246–321 ms |
| `findElements`, 3 positional and sibling forms on a screen with one flat list of 400 rows | 303–328 ms | 358–395 ms |

So class chain is much faster only for `findElement` with many matches. For one match the gain is small or none, and the last
row is slower by 30–92 ms. The emulator ran on an Apple M1 Pro; compare the columns, not the times with your own.

## Not checked

Other Android versions, physical phones, older drivers (class chain exists since 10.1.0), non-default driver settings. If a
locator behaves differently there, [open an issue](https://github.com/domovou69/xpath-to-android-class-chain/issues) with
the XPath, the class chain and the page source.
