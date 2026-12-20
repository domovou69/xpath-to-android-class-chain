// Where the feasibility scripts find the device oracle: the copy in this repository (audit/device).
'use strict';

const path = require('node:path');

const { CC } = require('../device/wd');

module.exports = { CC, dev: m => require(path.join(__dirname, '../device', m)) };
