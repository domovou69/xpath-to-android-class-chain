// convert() in the shape the audit scripts and their stored results use: { outcome: 'exact' | 'close' | 'skip', reason: text }.
// The library gives the shape of contract/report.schema.json (status, reason { code, message }); the audit keeps its own words,
// so that results/*.json and the labels in audit/spec stay as they were recorded.
'use strict';

const { convert: contract } = require('../lib/converter');

function convert(xpath, opts) {
  const { status, reason, ...rest } = contract(xpath, opts);
  return { outcome: status === 'unsupported' ? 'skip' : status, ...rest, ...(reason ? { reason: reason.message } : {}) };
}

module.exports = { convert };
