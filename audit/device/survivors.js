// Why a mutant of the S cases may survive: no screen can tell it from the right class chain, or the app cannot show
// such a screen. One line per mutant: case, number of the changed step, what the step became (nameOf() in mutants.js;
// android.widget. and android.view. are left out). run.js --mutants fails for a survivor that is not here and for an
// entry that a screen kills. Nesting makes order differences that are easy to miss: before an entry about structure
// goes in here, look for a tree with a container inside one of the same kind.
'use strict';

const GROUPS = {
  'the app has one package and a class chain sees no other': `
A07 1 **/*
A07 1 **/*[\`package CONTAINS 'io.github.domovou69.locatorlab'\`]
A07 1 **/*[\`package ==[c] 'io.github.domovou69.locatorlab'\`]`,

  'an element that is not displayed is not in the tree either': `
A13 1 **/Button`,

  'the value has no letters with two cases': `
A08 1 **/*[\`text ==[c] ''\`]
A10 1 **/*[\`content-desc ==[c] ''\`]
C07 1 **/SeekBar[\`text ==[c] '50.0'\`]
C14 1 **/*[\`content-desc ==[c] '' OR content-desc == nil\`]
G11 1 **/*[\`text ==[c] '\\uE163'\`]`,

  'a class name has no line break: nothing for (?d) to change, nothing after $': `
C18 1 **/*[\`class MATCHES '(?s:.*)(?:Image(Button|View)$)(?s:.*)'\`]
C18 1 **/*[\`class MATCHES '(?d)(?s:.*)(?:Image(Button|View)$)'\`]`,

  '(?d) changes only a bare `.`, `^` and `$`, and the pattern has none': `
H02 1 **/*[\`text MATCHES '(?s:.*)(?i:total)(?s:.*)'\`]
H04 1 **/*[\`content-desc MATCHES '(?s:.*)(?:a*)(?s:.*)' OR content-desc == nil\`]
H05 1 **/*[\`text MATCHES '(?s:.*)(?:[a-z&&[^aeiou]]+)(?s:.*)'\`]
H07 1 **/*[\`text MATCHES '(?s:.*)(?s:Line 1.Line 2)(?s:.*)'\`]`,

  'the pattern starts with ^: nothing can come before it': `
H01 1 **/*[\`text MATCHES '(?d)(?:^Total: \\\\d+$)(?s:.*)'\`]
H03 1 **/*[\`text MATCHES '(?d)(?i:^ok$)(?s:.*)'\`]
H08 1 **/*[\`text MATCHES '(?d)(?:^\\\\p{Lu}+$)(?s:.*)'\`]`,

  'a* matches the empty string, so the condition is always true and one .* is enough': `
H04 1 **/*
H04 1 **/*[\`content-desc MATCHES '(?d)(?:a*)(?s:.*)' OR content-desc == nil\`]
H04 1 **/*[\`content-desc MATCHES '(?d)(?s:.*)(?:a*)' OR content-desc == nil\`]`,

  'the case finds nothing on purpose, and the mutant only narrows it': `
P10 1 **/*[\`text == 'Deep marker'\`][1]
P10 1 *[\`text == 'Deep marker'\`]
P10 1 **/TextView[\`text == 'Deep marker'\`]
K02 1 **/*[\`resource-id == 'untagged_text'\`][1]
K02 1 *[\`resource-id == 'untagged_text'\`]
K02 1 **/TextView[\`resource-id == 'untagged_text'\`]
K09 1 **/*[\`text == 'Item 20'\`][1]
K09 1 *[\`text == 'Item 20'\`]
K09 1 **/TextView[\`text == 'Item 20'\`]`,

  'the first four containers belong to the window, each is the only child of the one before': `
P01 1 *
P01 2 *
P01 3 *
P01 4 *
P02 1 *
P02 2 *
P02 3 *
P02 4 *
P03 1 *
P03 2 *
P03 3 *
P03 4 *`,

  'the window root is a FrameLayout, the first in the document, and its first child is a LinearLayout: [1] ends there on every screen': `
E11 1 **/*
E11 2 ^*[\`class == 'FrameLayout'\`]
E11 2 ..
E11 2 ..[\`class CONTAINS 'FrameLayout'\`]
E11 2 ..[\`class ==[c] 'FrameLayout'\`]
E11 3 **/LinearLayout[1]
E11 3 *[1]
E19 1 **/*
E19 2 ^*[\`class == 'FrameLayout'\`]
E19 2 ..
E19 2 ..[\`class CONTAINS 'FrameLayout'\`]
E19 2 ..[\`class ==[c] 'FrameLayout'\`]
E19 3 **/LinearLayout[1]
E19 3 *[1]
E21 2 ^*[\`class == 'FrameLayout'\`]
E21 2 ../..[\`class == 'FrameLayout'\`]
E21 2 ..
E21 2 ..[\`class CONTAINS 'FrameLayout'\`]
E21 2 ..[\`class ==[c] 'FrameLayout'\`]
E21 3 **/*[1]`,

  'the window root is a FrameLayout and holds everything, so the first step keeps every LinearLayout': `
E07 1 FrameLayout
E07 1 **/*`,

  'the FrameLayout and the LinearLayout of the window hold the whole screen: if any TextView "Item" exists, both pass, and every Button is inside both': `
F13 1 **/*[$class == 'TextView' AND text == 'Item'$]
F13 1 **/FrameLayout[$class == 'TextView' AND text == 'Item'$]`,

  'the first descendant of an element is its first child': `
E09 2 **/*[1]`,

  'the step ends on another sibling (or on several) of the same row, and the next step goes from any of them to the same place: to the parent or to the first of its kind': `
E14 3 >LinearLayout[1]
E14 3 >LinearLayout
E14 3 >*[2]
E15 2 <LinearLayout[1]
E15 2 <LinearLayout
E15 4 *
E16 3 >LinearLayout[1]
E16 3 >LinearLayout
E16 3 >*[2]
E16 4 <LinearLayout[-2]
E16 4 <LinearLayout[1]
E16 4 <LinearLayout
E16 4 <*[-1]
E16 6 *
E17 2 <*[1]
E17 2 <*
N07 2 <ViewGroup[1]
N07 2 <ViewGroup
N07 6 *
N16 2 >LinearLayout[1]
N16 2 >LinearLayout
P02 6 *
P03 7 *
K11 3 >*[\`class == 'View' OR class == nil\`][\`resource-id == 'item'\`][1]
K11 3 >*[\`class == 'View' OR class == nil\`][\`resource-id == 'item'\`]
K11 3 >*[\`resource-id == 'item'\`][2]
K11 3 >*[\`class CONTAINS 'View' OR class == nil\`][\`resource-id == 'item'\`][2]
K11 3 >*[\`class ==[c] 'View' OR class == nil\`][\`resource-id == 'item'\`][2]
K11 3 >*[\`class == 'View' OR class == nil\`][2]
K11 3 >*[\`class == 'View' OR class == nil\`][\`resource-id CONTAINS 'item'\`][2]
K11 3 >*[\`class == 'View' OR class == nil\`][\`resource-id ==[c] 'item'\`][2]
K13 2 <*[1]
K13 2 <*`,

  'the step reaches more anchors in the row, but each of them leads to an element the case finds too, and none of them earlier': `
N11 2 <LinearLayout[1]
N11 2 <LinearLayout
N12 2 <LinearLayout
N13 2 <*[\`text == 'Name'\`]
N18 2 <LinearLayout
K07 2 <TextView[\`text == 'Press'\`]`,

  'the way up reaches the same parents: the steps after it check them and the target again, the first one stays the first, and the warning covers another order of the rest': `
F02 1 **/*
F02 2 ^*[\`class == 'FrameLayout'\`]
F04 2 **/*
F06 2 ^*[\`class == 'ListView' AND resource-id == 'com.example.app:id/second'\`]`,
};

const REASONS = new Map(Object.entries(GROUPS).flatMap(([why, names]) => names.trim().split('\n').map(name => [name, why])));

module.exports = { REASONS, GROUPS };
