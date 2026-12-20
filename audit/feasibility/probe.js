#!/usr/bin/env node
// Probes for the pilot's wrong answers: how class chain reads a missing vs empty text / resource-id, and a node
// without a class name (the page source calls it android.view.View).
'use strict';
const { CC, dev } = require('./paths');
const { Session, launch } = dev('wd');
const n = (c, t, x = {}) => ({ c, ...(t === undefined ? {} : { t }), ...x });
const screen = { name: 'probe', root: n('android.widget.LinearLayout', undefined, { k: [
  n('android.widget.TextView', undefined, { id: 'P', d: 'no-text' }),
  n('android.widget.TextView', '', { id: 'P', d: 'empty-text' }),
  n('android.widget.TextView', 'x', { d: 'no-id' }),
  n('android.widget.TextView', 'y', { id: '', d: 'empty-id' }),
  n(null, 'z', { d: 'no-class' }),
  n('android.view.View', 'v', { d: 'view-class' }),
] }) };
const Q = [
  ['xpath', '//*[@resource-id="P" and @text=""]'], [CC, "**/*[`resource-id == 'P' AND text == ''`]"], [CC, "**/*[`resource-id == 'P' AND text == nil`]"],
  ['xpath', '//*[@resource-id=""]'], ['xpath', '//*[not(@resource-id)]'], [CC, "**/*[`resource-id == ''`]"], [CC, "**/*[`resource-id == nil`]"],
  ['xpath', '//android.view.View'], [CC, '**/android.view.View'], [CC, "**/*[`class == nil`]"], [CC, "**/*[`class == 'android.view.View' OR class == nil`]"],
];
(async () => {
  const s = await Session.open();
  try {
    await launch(screen);
    for (const [u, v] of Q) {
      const r = await s.findAll(u, v);
      const ds = r.error ? r.error : await Promise.all(r.ids.map(id => s.attr(id, 'content-desc')));
      console.log((u === 'xpath' ? 'XP ' : 'CC ') + v.padEnd(70), JSON.stringify(ds));
    }
  } finally { await s.close(); }
})().catch(e => { console.error(e); process.exit(1); });
