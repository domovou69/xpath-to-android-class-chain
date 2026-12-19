// Where the stage 0 scripts find the device oracle: the copy in this repository (audit/device).
'use strict';

const path = require('node:path');

const { CC } = require('../audit/device/wd');

module.exports = { CC, dev: m => require(path.join(__dirname, '../audit/device', m)) };
