'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { plan, isNewer, versionLines } = require('../audit/upstream/check');

const pinned = { appium: '4.1.0', 'appium-uiautomator2-driver': '10.8.8' };
const latest = (a, d, server = '11.7.14') => ({
  appium: { version: a },
  'appium-uiautomator2-driver': { version: d, dependencies: { 'appium-uiautomator2-server': `^${server}` } },
});

test('versions compare numerically, a prerelease is not newer than its release', () => {
  assert.ok(isNewer('10.10.0', '10.9.9'));
  assert.ok(!isNewer('4.1.0', '4.1.0'));
  assert.ok(!isNewer('4.1.0-beta.1', '4.1.0'));
});

test('same versions: nothing to do', () => {
  assert.equal(plan(pinned, latest('4.1.0', '10.8.8'), [], '11.7.14').action, 'none');
});

test('a new driver opens one issue that names the server compare', () => {
  const d = plan(pinned, latest('4.1.0', '10.9.0', '11.8.0'), [], '11.7.14');
  assert.equal(d.action, 'open');
  assert.equal(d.title, 'Upstream: appium-uiautomator2-driver 10.9.0');
  assert.match(d.body, /appium-uiautomator2-server@11\.7\.14\.\.\.appium-uiautomator2-server@11\.8\.0/);
});

test('an open issue with the same title is not duplicated; a newer release gets a new title', () => {
  const l = latest('4.2.0', '10.8.8');
  const first = plan(pinned, l, [], '11.7.14');
  assert.equal(plan(pinned, l, [first.title], '11.7.14').action, 'skip');
  assert.equal(plan(pinned, latest('4.3.0', '10.8.8'), [first.title], '11.7.14').action, 'open');
});

test('every run names the pinned and the latest version of each package', () => {
  assert.deepEqual(versionLines(pinned, latest('4.1.0', '10.9.0')), [
    'appium: pinned 4.1.0, latest 4.1.0: no newer release',
    'appium-uiautomator2-driver: pinned 10.8.8, latest 10.9.0: newer release',
  ]);
});
