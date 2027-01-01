# Environment

The versions the results in this repository are valid for. The target is the **latest release** of Appium, the driver
and their dependencies, not a cloud provider's image. Device runs record their versions in each result file. When a
version here changes, the affected results are re-run.

## Appium stack (pinned)

| Item | Version | Source |
| --- | --- | --- |
| `appium` | 4.2.0 (2026-12-29) | npm, local devDependency; needs Node `^22.22.2`, `^24.15.0` or `>=26` |
| `appium-uiautomator2-driver` | 10.13.4 (2026-12-30) | npm, local devDependency |
| UiAutomator2 server | 11.10.10 | pinned by the driver; tag `appium-uiautomator2-server@11.10.10` of `appium/appium-android` |
| `androidx.test.uiautomator` | 2.4.1 | the server's `gradle/libs.versions.toml` |
| XPath engine | PsychoPath XPath 2.0, package `xpath2-processor` 2.1.0 | the same file |

- The strategy `-android class chain` exists since driver 10.1.0 (server 11.5.0); older drivers reject it. Versions
  between 10.1.0 and the pinned one are not tested by the converter's runs.
- The feasibility run ran on Appium 4.0.1, driver 10.1.0, server 11.5.0. The S cases and the
  forms ran on the pinned stack (2027-01-01). The order probe, the R fuzz, the mutants and the speed runs ran on Appium
  4.1.0, driver 10.8.8, server 11.7.14 and were not repeated: the class chain and predicate code of the server is the same
  ([changes](../reference/changes-since-11.7.14.md)).
- Driver settings: defaults only.

## Device

| Item | Value |
| --- | --- |
| AVD | `AOSP_API_36`: `system-images;android-36;default;arm64-v8a` rev. 2 (AOSP Android 16, no Google services) |
| Screen / CPU / RAM | 1080×2400, 420 dpi / 4 cores / 4 GB |
| Start | `emulator -avd AOSP_API_36 -no-window -no-snapshot-load -no-boot-anim -no-audio` |
| Power | AC only, macOS Low Power Mode off (the scripts refuse otherwise), one emulator at a time |
| Appium port | 4725 (`npm run appium`); 4723 and 4724 belong to the sibling converters. `APPIUM_URL` overrides it |

## Host

| Item | Value |
| --- | --- |
| Machine | Apple M1 Pro, 16 GB |
| Node | CI runs 24 and 26; the package needs Node 24 or newer |
| JDK, Android SDK | JDK bundled with Android Studio, `~/Library/Android/sdk`; Appium needs `ANDROID_HOME` and `JAVA_HOME` exported |

## Oracle app

LocatorLab ([audit/device/LocatorLab/](../audit/device/LocatorLab/)): Gradle 9.8.1, Android Gradle Plugin 9.4.1
(built-in Kotlin 2.2.10), compileSdk / targetSdk 37, minSdk 30, debug build; Compose BOM 2026.09.00 (UI 1.12.1) for
`ComposeActivity`.

```sh
export ANDROID_HOME=~/Library/Android/sdk JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
(cd audit/device/LocatorLab && ./gradlew assembleDebug)   # the first build downloads ≈260 MB; then --offline works
adb install -r audit/device/LocatorLab/app/build/outputs/apk/debug/app-debug.apk
```
