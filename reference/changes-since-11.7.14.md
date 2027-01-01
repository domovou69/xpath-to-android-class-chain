# What changed between server 11.7.14 and 11.10.10

Compared on 2027-01-01: the file list and the patches between the two tags, server package and `xpath2-processor`. The
rows and line numbers of this reference stay at tag 11.7.14.

**No rule changes.** No file under `S/utils/classchain/` or `S/utils/predicate/` changed.

| Change | Where | Effect on the converter |
| --- | --- | --- |
| An XPath lookup is limited: 10 seconds, 64 MB of estimated memory, 10 000 characters | `S/core/AccessibilityNodeInfoDumper.java`, `xpath2-processor` 2.0.7 → 2.1.0 | None on the rules. A heavy XPath can now fail where its class chain works |
| `findElements` returns only as many elements as the element cache holds; the setting `elementsCacheOverflowPolicy` makes it fail instead | `S/handler/FindElements.java`, `S/model/ElementsCache.java` | None: the limit is the same for both strategies |
| New attributes `supplemental-description` and `container-title` | `S/utils/Attribute.java` | None: an XPath that tests them is skipped, like the other attributes without a rule |
| The rest: W3C actions, alerts, `sendKeys`, names of web elements | | None |
