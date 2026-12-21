// Page logic. convertLines is pure (no DOM): site/check.js runs it against the library. The rest runs in a browser only.
(function (root) {
  'use strict';

  // kind: exact, close (converted with a warning) or unsupported (no class chain, a reason instead)
  function convertLines(text, convert, opts) {
    return String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((input) => {
      const r = convert(input, opts);
      return {
        input,
        kind: r.status,
        output: r.locator || null,
        findElement: r.status === 'unsupported' ? null : r.findElement,
        warnings: r.warnings || [],
        reason: r.reason ? r.reason.message : null,
      };
    });
  }

  // One example per outcome; site/check.js asserts that each line gives its label.
  const EXAMPLES = [
    { label: 'exact', text: "//android.widget.Button[@text='OK']" },
    { label: 'close', text: '//android.widget.FrameLayout/android.widget.LinearLayout[1]' },
    { label: 'unsupported', text: '//android.widget.Button[last()]' },
  ];

  const api = { convertLines, EXAMPLES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Playground = api;
  if (typeof document === 'undefined') return;

  const lib = root.ClassChain;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // textContent, never innerHTML: the input is user text
    return e;
  };

  function render() {
    const out = $('out');
    out.replaceChildren();
    const opts = $('start').checked ? { start: true } : undefined;
    for (const r of convertLines($('input').value, lib.convert, opts)) {
      const row = el('div', `row ${r.kind}`);
      row.append(el('div', 'muted', r.input), el('strong', null, r.kind));
      if (r.output) {
        const copy = el('button', null, 'Copy');
        copy.onclick = () => navigator.clipboard && navigator.clipboard.writeText(r.output);
        row.append(el('pre', null, r.output), copy);
        if (r.findElement === false) row.append(el('div', 'muted', 'findElement: the first element can differ'));
      }
      for (const w of r.warnings) row.append(el('div', null, `Warning: ${w}`));
      if (r.reason) row.append(el('div', null, `Not converted: ${r.reason}`));
      out.append(row);
    }
  }

  for (const e of EXAMPLES) {
    const b = el('button', null, e.label);
    b.onclick = () => { $('input').value = e.text; render(); };
    $('examples').append(b, ' ');
  }
  $('input').addEventListener('input', render);
  $('start').addEventListener('change', render);
  $('input').value = EXAMPLES[0].text;
  render();
})(typeof globalThis !== 'undefined' ? globalThis : window);
