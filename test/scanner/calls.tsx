// WebdriverIO: $('…'), $$('…') and findElement(s)('xpath', '…') are rewritten, the rest is only reported
import { $, $$, browser, driver } from '@wdio/globals';
import type { ChainablePromiseElement } from 'webdriverio';

const ROW = '//a.Row[@text="constant"]';
const PAIR = ['xpath', '//a.Row[@text="pair"]'];

export class LoginPage {
  get ok() { return $('//a.Button[@text="OK"]'); }
  get title(): ChainablePromiseElement {
    return driver.$("//a.Text[@resource-id='com.app:id/title']");
  }
  get plain() { return $('//a.Button'); }
  get rows() { return $$('//a.List/a.Row'); } // findElements: close
  get firstRow() { return $('//a.List/a.Row'); }
  get notStrict() { return $('//a.Button[@text="OK"]', { strict: false }); }
  get other() { return $('~login'); }
  get web() { return $('//div'); }

  row(name: string) { return $(`//a.Row[@text="${name}"]`); }
  joined(name: string) { return $('//a.Row[@text="' + name + '"]'); }
  deep(name: string) { return $(`//a.Row[@text="${[name].map(n => { return { n }.n; })}"]`); }
  descendant() { return browser.$(`//a.Row[.//a.Text[@text="A"]]`); }
  quotes() { return $('//a.Text[@text="it\'s `here`"]'); }
  lineBreak() { return $('//a.Text[@text="Line 1\nLine 2"]'); }
  toast() { return $('//*[@text="Saved"]'); }

  async fromElement(container: WebdriverIO.Element, index: number) {
    await container.$('.//a.Text[@text="A"]').click();
    await $('~list').$('//a.Text[@text="A"]').click();
    await (await $('~list')).$('//a.Text[@text="A"]').click();
    await $$('~list')[0].$('//a.Text[@text="A"]').click();
    await this.rowAt(index)
      .$('//a.Text[@text="A"]').click();
    const list = await $('~list');
    return list.$$('//a.Text[@text="A"]');
  }
  rowAt(index: number) { return $$('~row')[index]; }

  async protocol() {
    await driver.findElement('xpath', '//a.List/a.Row');
    await driver.findElements("xpath", "//a.Row[@text='x']");
    await driver.findElement('xpath', '//a.Text[@text="Line 1\nLine 2"]');
  }

  choose(big: boolean) {
    const byHelper = AndroidSelector.by().xpath('//a.Row[@text="helper"]');
    const byObject = { strategy: 'xpath', selector: '//a.Row[@text="object"]' };
    const byKey = { xpath: '//a.Row[@text="key"]' };
    const byClass = By.xpath('//a.Row[@text="By"]');
    return $(big ? '//a.Row[@text="big"]' : '//a.Row[@text="small"]');
  }
}
