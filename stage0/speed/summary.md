# Lookup speed (2026-12-19)

AOSP_API_36, Android 16; Appium 4.0.1, driver 10.1.0, server 11.5.0. 7 passes, median ms of one cold lookup (findElement; findElements for the "all" rows).

## speed-small

| Locator | Matches | Class chain | UiSelector | XPath | CC / UiSel | CC / XPath |
| --- | --- | --- | --- | --- | --- | --- |
| text | 1 | 1233.5 | 706.2 | 939.6 | 1.75 | 1.31 |
| resource id | 1 | 388.3 | 497.1 | 706.2 | 0.78 | 0.55 |
| desc starts with | 1 | 185 | 197.7 | 224.9 | 0.94 | 0.82 |
| class + checked | 1 | 160.4 | 163.8 | 214.6 | 0.98 | 0.75 |
| text contains | 1 | 163.5 | 239 | 238.4 | 0.68 | 0.69 |
| regex | 1 | 233.5 | 187.2 | 307.7 | 1.25 | 0.76 |
| child of id | 1 | 151.7 | 206.8 | 198.9 | 0.73 | 0.76 |
| position | 1 | 198 | 155.7 | 197.9 | 1.27 | 1.00 |
| all buttons | 7 | 150.2 | 257.7 | 262.7 | 0.58 | 0.57 |
| all with id | 6 | 195.9 | 256.4 | 246.9 | 0.76 | 0.79 |

## speed-large

| Locator | Matches | Class chain | UiSelector | XPath | CC / UiSel | CC / XPath |
| --- | --- | --- | --- | --- | --- | --- |
| text | 1 | 1400.4 | 1291.5 | 1609.6 | 1.08 | 0.87 |
| resource id | 1 | 1142.9 | 1280.2 | 1944.6 | 0.89 | 0.59 |
| desc starts with | 1 | 382.1 | 845.5 | 436.1 | 0.45 | 0.88 |
| class + checked | 1 | 374 | 355.5 | 344.3 | 1.05 | 1.09 |
| text contains | 1 | 340.7 | 317.4 | 484.9 | 1.07 | 0.70 |
| regex | 1 | 352.1 | 328.4 | 481.4 | 1.07 | 0.73 |
| child of id | 1 | 417.4 | 367.3 | 322.1 | 1.14 | 1.30 |
| position | 1 | 278.2 | 298.1 | 414.9 | 0.93 | 0.67 |
| all buttons | 61 | 1380.3 | 5960.3 | 1911.8 | 0.23 | 0.72 |
| all with id | 60 | 1746.4 | 4344.9 | 1994.8 | 0.40 | 0.88 |
