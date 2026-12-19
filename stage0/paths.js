// Stage 0 reuses the device oracle of xpath-to-uiselector (LocatorLab, screens, WebDriver client) from its local
// checkout instead of copying it. Set UISEL to another checkout if needed.
'use strict';

const os = require('node:os');
const path = require('node:path');

const UISEL = process.env.UISEL || path.join(os.homedir(), 'projects/xpath-to-uiselector');
const CC = '-android class chain';

module.exports = { UISEL, CC, dev: m => require(path.join(UISEL, 'audit/device', m)) };
