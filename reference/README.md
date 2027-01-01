# Reference

What the converter relies on, read from the sources at tag
[`appium-uiautomator2-server@11.7.14`](https://github.com/appium/appium-android/tree/appium-uiautomator2-server%4011.7.14)
of `appium/appium-android` (pins: [docs/environment.md](../docs/environment.md)). The sources are Apache-2.0 (server)
and EPL-2.0 (PsychoPath).

| File | What | Ids |
| --- | --- | --- |
| [class-chain.md](class-chain.md) | chain syntax, steps, positions, axes, result order, search scope | `CC-…` |
| [predicate.md](predicate.md) | predicate syntax, operators, `nil`, case folding, `MATCHES` | `PR-…` |
| [attributes.md](attributes.md) | how a class chain and the XPath page source read the same attribute | `AT-…` |
| [xpath.md](xpath.md) | PsychoPath XPath 2.0 as the server runs it | `XP-…` |
| [changes-since-11.5.0.md](changes-since-11.5.0.md) | what changed between the server of the feasibility run and 11.7.14 | |
| [changes-since-11.7.14.md](changes-since-11.7.14.md) | what changed between 11.7.14 and the pinned server | |

Paths are shortened:

- `S/` = `packages/uiautomator2-server/app/src/main/java/io/appium/uiautomator2/`
- `X/` = `packages/xpath2-processor/org.eclipse.wst.xml.xpath2.processor/src/org/eclipse/wst/xml/xpath2/processor/`

`File.java:10-20` is a line range at the tag above.

## How far to trust a row

Every row is cited by at least one S case ([audit/spec/cases.js](../audit/spec/cases.js), checked by `npm run
spec:check`), and every case ran on the pinned stack in stage 2
([results](../audit/device/results/s.json)). Where the device disagreed, the row was corrected. The **Check** column says
how the row was first established:

- **source**: read only.
- **JVM**: the server's own parser and evaluator also ran on a computer, with a fake tree. This proves what the code
  does, not what Android reports.
- **feasibility run**: seen on the device with server 11.5.0.
- **device**: measured or corrected in stage 2 on the pinned stack (S cases, `audit/device/order-probe.js`).

The JVM comparison ran 38 pairs of XPath and class chain on 4000 random trees (three class names, six levels) against
the JDK's XPath 1.0 engine. Numbers in the rows come from it. Random trees nest the same class far more often than real
screens do, so the numbers show that a difference exists, not how often users meet it.

## Facts of PLAN.md and their rows

| Fact | Rows |
| --- | --- |
| A node without a class | AT-03, CC-04 |
| `text == ''` | AT-04, PR-06 |
| A missing `resource-id` | AT-06, PR-05, PR-06 |
| Positions are global | CC-08, CC-11, CC-12, AT-10 |
| Toasts are not searched | CC-21, AT-14 |
| `MATCHES` takes the whole value | PR-10, PR-11, XP-06 |
| Text tests are case-sensitive, `[c]` | PR-08, PR-09, XP-05, XP-07 |
| Axes; position on an axis | CC-13, CC-14, CC-15 |
| Order of the results | CC-16, CC-17, XP-03 |
| `snapshotMaxDepth` | CC-20, AT-13 |
