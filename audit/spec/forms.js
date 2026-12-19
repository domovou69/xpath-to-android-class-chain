// Forms the converter writes beyond the hand-written chains of cases.js: combinations of the same reference rows, each
// proven on the device before the converter may use it (audit/device/run.js --forms → results/forms.json).
// They are not S cases: the S score keeps its 173 cases with a form.
//
//   exact, close   as in cases.js; a close form may show no difference on these screens (`shown: false` in the results)
//   skip           `tried` is the chain one would guess, the device shows that it is wrong
// `W-A19` is the S case A19 with the chain of the converter.
'use strict';

const r = String.raw;
const NAMES = { F: 'android.widget.FrameLayout', L: 'android.widget.LinearLayout', G: 'android.view.ViewGroup', T: 'android.widget.TextView', B: 'android.widget.Button', V: 'android.view.View', LV: 'android.widget.ListView' };
const x = s => s.replace(/\{(F|L|G|T|B|V|LV)\}/g, (m, k) => NAMES[k]);

const exact = (id, xpath, chain) => ({ id, xpath: x(xpath), expect: 'exact', chain: x(chain) });
const close = (id, xpath, chain, first) => ({ id, xpath: x(xpath), expect: 'close', chain: x(chain), first });
const skip = (id, xpath, reason, tried) => ({ id, xpath: x(xpath), expect: 'skip', finds: 'elements', reason, tried: x(tried) });

const FORMS = [
  // S cases the converter writes in another way than the hand-written chain
  exact('W-A19', '//*[@class="com.example.app.Outer$Inner"]', "**/*[`class == 'com.example.app.Outer$Inner'`]"),
  exact('W-A23', '//*[@class="{V}"]', "**/*[`class == '{V}'`]"),
  exact('W-D06', '//*[not(contains(@content-desc,"menu"))]', "**/*[`NOT content-desc CONTAINS 'menu'`]"),
  exact('W-X05', '//*[self::{T} or self::{V}][@text="x"]', "**/*[`class IN {'{T}', '{V}'} OR class == nil`][`text == 'x'`]"),
  exact('W-F07', '//*/{L}', '**/{L}'),
  close('W-P02', '/hierarchy/{F}/{L}/{F}/{F}/{L}/{L}[2]/{T}[1]', '{F}/{L}/{F}/{F}/{L}/{L}/<{L}[-1]/>{L}[1]/{T}[1]', true),
  // descendants of child steps: up with ^
  close('W01', '//{F}/{L}//{G}', "**/{G}/^{L}/..[`class == '{F}'`]/{L}/**/{G}", true),
  close('W02', '//{F}/{L}//{G}/{F}', "**/{F}/..[`class == '{G}'`]/^{L}/..[`class == '{F}'`]/{L}/**/{G}/**/{F}/..[`class == '{G}'`]/{F}", true),
  close('W03', '//{L}/{G}//{G}', "**/{G}/^{G}/..[`class == '{L}'`]/{G}/**/{G}", true),
  close('W04', '//{F}/{L}//{G}[2]', "**/{G}/<{G}[-1]/>{G}[1]/^{L}/..[`class == '{F}'`]/{L}/**/{G}/<{G}[-1]/>{G}[1]", true),
  close('W05', '//{LV}/{L}//{T}[@text="Item"]', "**/{T}[`text == 'Item'`]/^{L}/..[`class == '{LV}'`]/{L}/**/{T}[`text == 'Item'`]", true),
  close('W06', '//{L}/{F}//{L}//{G}', "**/{G}/^{L}/^{F}/..[`class == '{L}'`]/{F}/**/{L}/**/{G}", false),
  close('W07', '//{L}/{F}//{L}/{G}//{F}', "**/{F}/^{G}/..[`class == '{L}'`]/^{F}/..[`class == '{L}'`]/{F}/**/{L}/{G}/**/{F}", false),
  // runs under another element
  close('W08', '//{F}//{L}/{G}/{F}', "**/{F}/**/{L}/**/{G}/**/{F}/..[`class == '{G}'`]/..[`class == '{L}'`]/{G}/{F}", true),
  exact('W09', '//{G}//{F}/{L}[2]', "**/{G}/**/{F}/**/{L}/<{L}[-1]/..[`class == '{F}'`]/{L}/<{L}[-1]/>{L}[1]"),
  close('W10', '//{L}//{T}[@text="Name"]/../{T}', "**/{L}/**/{T}/../{T}[`text == 'Name'`]/../{T}", true),
  close('W11', '//{L}//{T}[@text="Name"]/..', "**/{L}/**/{T}[`text == 'Name'`]/..", false),
  close('W12', '//{F}//{L}/{F}//{G}', "**/{F}/**/{L}/**/{F}/..[`class == '{L}'`]/{F}/**/{G}", false),
  // a step after a position
  close('W13', '//{L}[2]/{T}', "**/{T}/..[`class == '{L}'`]/<{L}[-1]/>{L}[1]/{T}", true),
  close('W14', '//{L}[3]/{L}', "**/{L}/..[`class == '{L}'`]/<{L}[2]/>{L}[2]/<{L}[-1]/>{L}[2]/{L}", true),
  close('W15', '//{LV}/{L}[2]/{T}', "**/{T}/..[`class == '{L}'`]/<{L}[-1]/..[`class == '{LV}'`]/{L}/<{L}[-1]/>{L}[1]/{T}", true),
  exact('W16', '//{L}/{L}[2]/{T}[2]', "**/{T}/<{T}[-1]/..[`class == '{L}'`]/<{L}[-1]/..[`class == '{L}'`]/{L}/<{L}[-1]/>{L}[1]/{T}/<{T}[-1]/>{T}[1]"),
  close('W17', '//{F}/{L}/{G}[2]', "**/{G}/<{G}[-1]/..[`class == '{L}'`]/..[`class == '{F}'`]/{L}/{G}/<{G}[-1]/>{G}[1]", true),
  close('W18', '//{L}/{L}/{L}[2]/{T}', "**/{T}/..[`class == '{L}'`]/<{L}[-1]/..[`class == '{L}'`]/..[`class == '{L}'`]/{L}/{L}/<{L}[-1]/>{L}[1]/{T}", false),
  exact('W19', '//{L}[2]//{T}', '**/{L}/<{L}[-1]/>{L}[1]/**/{T}'),
  exact('W20', '//{L}[2]/..', '**/*/{L}/<{L}[-1]/>{L}[1]/..'),
  exact('W21', '//{L}[2]/following-sibling::{G}[1]', '**/{G}/<{L}[1]/<{L}[-1]/>{L}[1]/>{G}[1]'),
  // ancestors and siblings with a step after them
  close('W22', '//{G}/ancestor::{F}/{L}', "**/{L}/..[`class == '{F}'`][$class == '{G}'$]/{L}", true),
  close('W23', '//{T}[@text="Item"]/ancestor::{L}[1]//{B}', "**/{T}[`text == 'Item'`]/^{L}[1]/**/{B}", false),
  close('W24', '//{T}[@text="Item"]/ancestor::{L}[1]/{T}[2]', "**/{T}[`text == 'Item'`]/^{L}[1]/{T}/<{T}[-1]/>{T}[1]", false),
  close('W25', '//{T}/ancestor::{L}[last()]', '**/{T}/^{L}[-1]', false),
  close('W26', '//{L}/following-sibling::{G}[1]/{F}', "**/{F}/..[`class == '{G}'`]/<{L}[1]/>{G}[1]/{F}", true),
  close('W27', '//{L}/following-sibling::{G}/following-sibling::{G}', '**/{G}/<{G}/<{L}[-1]/>{G}/>{G}', true),
  exact('W28', '//{T}[@text="Name"]/parent::*/following-sibling::*[1]', "**/*/<*/{T}[`text == 'Name'`]/../>*[1]"),
  close('W29', '//{L}/{LV}/following-sibling::{L}', "**/{L}/<{LV}[-1]/..[`class == '{L}'`]/{LV}/>{L}", true),
  close('W30', '//{T}[@text="Name"]/../preceding-sibling::{T}', "**/{T}/>*/{T}[`text == 'Name'`]/../<{T}[-1]", true),
  // one element first
  exact('W31', '(//{L})[2]/{L}/{T}', '**/{L}[2]/{L}/{T}'),
  exact('W32', '(//{L})[3]/following-sibling::{L}', '**/{L}[3]/>{L}'),
  close('W33', '(//{T}[@text="Item"])[last()]/preceding-sibling::*', "**/{T}[`text == 'Item'`][-1]/<*[-1]", true),
  close('W34', '(//{B})[2]/ancestor::{L}', '**/{B}[2]/^{L}[-1]', true),
  exact('W35', '(//{L})[2]/{L}/{L}[2]', '**/{L}[2]/{L}/{L}/<{L}[-1]/>{L}[1]'),
  exact('W36', '(//{T}[@text="Name"])[1]/..//{T}', "**/{T}[`text == 'Name'`][1]/../**/{T}"),
  exact('W37', '(//{L})[2]/descendant::{T}[3]', '**/{L}[2]/**/{T}[3]'),
  exact('W38', '(//{B} | //{T})[4]', "**/*[`class IN {'{B}', '{T}'}`][4]"),
  // tests on children and descendants
  exact('W39', '//{L}[{L}/{B}]', '**/{L}/{L}/{B}/../..'),
  exact('W40', '//{L}[.//*]', '**/{L}/*/..'),
  exact('W41', '//{L}[{L}//{B}]', r`**/{L}/{L}[$class == '{B}'$]/..`),
  close('W42', '//{L}[{B}]/{T}', "**/{T}/..[`class == '{L}'`]/{B}/../{T}", true),
  exact('W43', '//{L}[{B}]//{T}', '**/{L}/{B}/../**/{T}'),
  exact('W44', '//{L}[{T}[@text="Item"] and {B}]', "**/{L}/{T}[`text == 'Item'`]/../{B}/.."),
  close('W45', '//{LV}[.//{B}]/{L}[2]/{T}', "**/{T}/..[`class == '{L}'`]/<{L}[-1]/..[`class == '{LV}'`][$class == '{B}'$]/{L}/<{L}[-1]/>{L}[1]/{T}", true),
  // the window root
  exact('W46', '//*/{F}', '**/{F}'),
  exact('W47', '//*//{F}', '**/{F}'),
  exact('W48', '/hierarchy/{F}/*', '{F}/*'),
  close('W49', '/hierarchy//{L}/{T}', "**/{T}/..[`class == '{L}'`]/{T}", true),
  // predicates
  exact('W50', '//*[@index="1" or @index="2"]', "**/*[`index IN {1, 2}`]"),
  exact('W51', '//*[not(@index=("1","2"))]', "**/*[`NOT index IN {1, 2}`]"),
  exact('W52', '//*[not(@text="Add" or @text="Item")]', "**/*[`NOT text IN {'Add', 'Item'}`]"),
  exact('W53', '//*[string-length(@content-desc)>4]', "**/*[`content-desc MATCHES '[\\\\s\\\\S]{5,}'`]"),
  exact('W54', '//*[string-length(@content-desc)<5]', "**/*[`NOT content-desc MATCHES '[\\\\s\\\\S]{5,}'`]"),
  exact('W55', '//{T}[contains(normalize-space(@text),"o t")]', "**/{T}[`text MATCHES '(?s:.*)o[ \\t\\r\\n]+t(?s:.*)'`]"),
  exact('W56', '//*[@bounds!="[0,63][270,151]"]', "**/*[`NOT (bounds.left == 0 AND bounds.top == 63 AND bounds.right == 270 AND bounds.bottom == 151)`]"),
  exact('W57', '//*[lower-case(@text)!="ok"]', "**/*[`NOT text ==[c] 'ok'`]"),
  exact('W58', '//*[upper-case(@text)!="OK"]', "**/*[`NOT text MATCHES '[oO][kK]'`]"),
  exact('W59', '//{T}[contains(upper-case(@text),"OTA")]', "**/{T}[`text MATCHES '(?s:.*)[oO][tT][aA](?s:.*)'`]"),
  exact('W60', '//*[contains(translate(@text,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz"),"tota")]', "**/*[`text MATCHES '(?s:.*)[tT][oO][tT][aA](?s:.*)'`]"),
  exact('W61', '//{B}[@text="Add"] | //{T}[@text="Item"]', "**/*[`class == '{B}' AND text == 'Add' OR class == '{T}' AND text == 'Item'`]"),
  exact('W62', '//{V}[@text="x"] | //{T}[@text="Total"]', "**/*[`(class == '{V}' OR class == nil) AND text == 'x' OR class == '{T}' AND text == 'Total'`]"),
  exact('W63', '//*[@resource-id!=""]', "**/*[`resource-id != nil`]"),
  exact('W64', '//*[@index!="0"]', "**/*[`index != 0`]"),
  exact('W65', '//*[matches(@content-desc,"^$|menu")]', "**/*[`content-desc MATCHES '(?d)(?s:.*)(?:^$|menu)(?s:.*)' OR content-desc == nil`]"),
  // <hierarchy> is a step and is counted in an XPath, but never returned
  skip('W66', '(//*)[2]', 'the XPath counts <hierarchy>', '**/*[2]'),
  skip('W67', '//*[.//{T}]/{F}', 'the parent can be <hierarchy>', "**/{F}/..[$class == '{T}'$]/{F}"),
  skip('W68', '//{L}/../../{F}', 'the parent can be <hierarchy>', '**/{F}/../*/{L}/../../{F}'),
];

// on the Compose screen only
const K_FORMS = [
  exact('W-K11', '//{V}[@resource-id="item"][3]', "**/*[`(class == '{V}' OR class == nil) AND resource-id == 'item'`]/<*[`(class == '{V}' OR class == nil) AND resource-id == 'item'`][2]/>*[`(class == '{V}' OR class == nil) AND resource-id == 'item'`][2]/<*[`(class == '{V}' OR class == nil) AND resource-id == 'item'`][-1]/>*[`(class == '{V}' OR class == nil) AND resource-id == 'item'`][2]"),
];

// S cases where the converter says something else than cases.js, each with the reason.
const DEVIATIONS = {
  F07: { outcome: 'exact', why: '//*/A is //A: every element has a parent. The chain of cases.js loses the window root when A is its class (W46), because `*` can be <hierarchy>' },
  P02: { outcome: 'close', why: 'the step before [2] has no position, so it can match several elements on another screen; then [1] is one element instead of one per parent (CC-10, CC-12)' },
};

module.exports = { FORMS, K_FORMS, DEVIATIONS };
