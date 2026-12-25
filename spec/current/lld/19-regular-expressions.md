# 19. Regular expressions

[Design index](README.md) · [Text and maps](18-text-and-maps.md) · [Libraries of ours](16-our-libraries.md)

State: built for JavaScript and Mojo. JavaScript uses its platform engine. The [Mojo engine](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/04-functions.md#13-regular-expressions) works on UTF-8 text. Both use the shared grammar in section 3.

## 1. What a program writes

    const date = /(?<year>\d{4})-(\d{2})/;

    const found = date.find(text);
    if (found !== null) console.log(found.group("year") ?? "");
    for (const word of /\w+/.findAll(text)) console.log(word.text);
    const clean = text.replaceAll(/\s+/, " ");

| Written | Meaning |
| --- | --- |
| `/pattern/flags` | a value of type `RegExp`. A wrong pattern is an error of the compiler. |
| `new RegExp(pattern, flags)` | the same from two texts. A wrong pattern is an `Error` when the program runs. |
| `r.test(text)` | whether there is a match |
| `r.find(text)`, `r.find(text, from)` | the first match from the beginning or from a position, a `Match`, or `null` |
| `r.findAll(text)` | the matches one after the other, for `for…of`. It has its own text and place, and looks for a match only when the next one is asked for. |
| `text.replace(r, by)`, `text.replaceAll(r, by)` | the text with the first match, or with all of them, replaced. `by` is a text, in which `$` has no meaning, or a function from a `Match` to a text. It is called at once for each match, in order, and is not kept. If it throws, the error goes on to the caller and there is no result. |
| `text.split(r)` | the parts between the matches, a `string[]`. Groups are not among them. |
| `m.text`, `m.start`, `m.end` | what a `Match` covers, and its two positions |
| `m.group(1)`, `m.group("year")` | the text of a group, or `null` if it took no part. A group that matched nothing gives `""`. 0 is the whole match. A number or a name that the pattern does not have is an `Error`. |
| `m.groupStart(1)`, `m.groupEnd("year")` | its positions in the text that was searched, or `null`. A group can lie outside of `m`, as in `/(?<=(a))b/`. |

## 2. Rules

- **What matches is what ECMAScript says**, on every platform: ECMA-262, 15th edition of 2024, section 22.2, with the flag `u`, without the flag `v` and without annex B. This holds for the order of alternatives, repetition, what a group holds after a repetition, references back, looking ahead and behind, `\d`, `\w`, `\s`, `\b`, `.`, `^`, `$` and `\p{…}`.
- **What is newer is refused** on every platform, also if the engine knows it: flags for a part of a pattern, `(?i:…)`, and one name for groups in different alternatives. The names for `\p{…}` are those of the edition. `Katakana_Or_Hiragana` is not among them: no character has this value, and engines refuse the name.
- **The numbers of a repetition are compared exactly.** `a{2147483648,2147483647}` is refused, because the lower bound exceeds the upper bound. V8 accepts it, since it cuts both numbers to the same limit. This is the one known difference from V8 with `u`, besides what is newer.
- **What programs for JavaScript lose:** escapes that only exist without `u`, such as `\-` outside of a set, octal escapes, halves of pairs, the set operations of `v`, and `\p{RGI_Emoji}`. The handbook lists them.
- **Whole characters.** A pattern always behaves as with the flag `u`, so half of a pair is never matched. **Reason:** a text of Tsonic has whole characters only.
- **Flags** are `i`, `m` and `s`. `u` and `v` are refused, because the first is always on and the second changes the meaning of sets. `g` and `y` are refused with a reason that names `findAll`, `replaceAll` and `find(text, from)`. A program that used `y` compares `m.start` with the position from which it searched. `d` is refused, because positions are always there. A flag that stands twice is refused.
- **Nothing is remembered.** A `RegExp` never changes. There is no `lastIndex`, and two calls with the same inputs give the same result.
- **Empty matches.** `findAll` and `replaceAll` go on one character further after an empty match, and take one at the end of the text once. `/(?:)/` has two matches in `😀`, and replacing them with `-` gives `-😀-`.
- **`split`** follows section 22.2.6.14 of the edition without the groups: `"😀".split(/(?:)/)` is `["😀"]`, `"".split(/(?:)/)` is `[]`, and `"".split(/x/)` is `[""]`.
- **`find(text, from)`** looks from a position of this text, and what stands in front of it can still be seen by `^`, `\b` and looking behind. A position of another text is an `Error`, as everywhere (part 18).
- **The type.** `RegExp` and `Match` belong to the language, without an import. A `RegExp` can be copied by itself, stored, given to another thread and lent to several at once. It has no `===` and is no key of a map. A `Match` keeps the text that was searched, the ranges of the groups and their names, holds no loan, and can be stored. The text of a group is made when it is asked for. A stored `Match` keeps the whole text in memory, as a `Position` does.
- **Time.** As in JavaScript, some patterns need very long for some texts. A program that takes patterns or texts from others has to know this. The handbook says it.
- **The Unicode version** is 17.0 on every target, as for `upper` and `lower` ([part 18](18-text-and-maps.md), section 1). It decides what `\p{…}`, and with `i` also a letter, matches. Another version comes only with a new version of the language.
- **JavaScript is the exception.** Its target uses the engine of the platform, and that one has its own version: 16.0 in Node 22.18.0, 17.0 in Node 24.24.0 and 26.13.1. Nothing corrects the difference, neither for an older nor for a later version. These answers differ with 16.0:
  - `\p{…}` for the 4803 characters that are new in 17.0. `/^\p{L}$/` does not match `𖺠` (U+16EA0).
  - `\p{…}` for some characters that both versions know. In 16.0, `Extended_Pictographic` has 672 characters more, for example `★`. `ʕ` (U+0295) is a lower case letter. 39 marks are not `Diacritic`, and some marks have other values of `Script_Extensions`.
  - A letter with `i`, if its other case is new. `/^𖺠$/i` does not match `𖺻`.
- **The patterns of a platform**, such as those of .NET, are used by importing its class. The syntax `/…/` never means them.

## 3. The frontend

- **Where a pattern begins.** At a `/` or `/=` where a primary expression begins, also at the beginning of a statement by the rules of Tsonic for line breaks. There the parser asks the scanner to read again from that `/`. Behind a complete expression both stay operators. `//` and `/*` are comments in every place, so an empty pattern is written `/(?:)/`.
- **Where it ends.** The scanner knows whether it is inside of `[…]`. A backslash and the character behind it are one unit, also inside of `[…]`, so `/\\/` ends at its last `/`. A `/` outside of `[…]` ends the pattern. A line feed, a carriage return, U+2028 or U+2029 is an error, also behind a backslash. All characters behind it that can be a part of a name are read as flags, so `/a/i2` and `/a/_` report the first wrong one.
- **Templates.** The scanner no longer skips a whole template in advance. The parser asks for one piece of text, reads the expression with the same parser as everywhere, and goes on behind its `}`. So `${/[}]/.test(t) ? "y" : "n"}` is read right. The limits for nesting and work stay as they are. Part 18, section 5, describes it in the same way.
- **Looking ahead.** The attempt to read type arguments after `<` ends at `/` and `/=`, because no type goes on with them. The preview that looks for the `:` of a conditional expression with an arrow function, and the way on after a mistake, go over source without a tree. They know where a pattern can begin from the token in front of it: not behind a name, a number, a text, `this`, `]`, or a `)`, except the `)` of `if`, `while` or `for`; behind everything else, also behind `}`, because no value of Tsonic ends with one. A word that is reserved is no name, except `this`, `super`, `true`, `false` and `null`, and every word behind a dot is one. `of` directly behind a name is the word of a loop. A preview that is given up reports nothing, and moves no mark past source that it has not read.
- **`new RegExp(text, flags)`** has other rules for the ends than the literal: an empty text, a `/` and a line break are allowed in it.
- **The pattern is checked** by one reader, written in Tsonic, for the grammar of the edition with `u`. The compiler uses it for literals. A program that calls `new RegExp` contains it, and it decides before the engine sees the pattern, so an engine that accepts more changes nothing. It gives the place of the first mistake and its reason. It counts the groups and their names for itself, and hands them out when typing needs them.
- **Typing.** `RegExp` and `Match` are types of the language like `Position`, and their members stand in the one list of offers (part 18, section 5). If the pattern is a literal at the place of the call, or a `const` of the body with one, a number or name in `group` that it does not have is an error of the compiler. The result of `find` has to be known for this, so it is a later step, and not part of the first form.
- **One member with two forms.** `replaceAll` takes a pattern or a text to look for ([part 18](18-text-and-maps.md#1-text)). After a text it takes a text and no function. After a pattern, `replace` and `replaceAll` take a text or a function, `split` a text or a pattern, `group` a number or a name. An offer names the other forms of its operation, and the form is chosen whose types all inputs have. An arrow function gets the type of the form with a function. For every other argument its own type says which form it is, and a bare number is a number of a group.
- **Core.** A pattern is a `PatternConstant` with its type, its text and its flags. The text is that of the source, and not decoded. Several rows can be equal, as with texts, so a target compares them before it makes an object. A pattern can be the value of a constant of a module.
- **Evaluation while building** does not run patterns. A constant that needs a match is CONST03.

| Mistake | Report |
| --- | --- |
| the pattern has no end on its line | SYN13 at the first `/`. The way on begins on the next line, as with a text. |
| a mistake in the pattern | REG01 at the place in the pattern, with the reason. The parser goes on, so the other mistakes of the file are found. |
| a flag | REG02 at the letter, with the reason |

**Files**

| File in tsonic/src | Owns | Excludes |
| --- | --- | --- |
| patterns/characters | which characters a name and a class of characters can have | the source of a program |
| patterns/properties | whether a name for `\p{…}` belongs to the edition | the characters that have it |
| patterns/property-names | the names themselves, one text for each kind, without an import | |
| patterns/name-rows | which characters begin a name and which go on with it, for Unicode 15.1. `scripts/letters.mjs` writes this file. | |
| patterns/pattern | the text and the flags of a pattern, and a mistake with its place and reason, as data | whether a pattern is right |
| patterns/flags | the flags and what is wrong with a letter | the pattern |
| patterns/reader | the grammar of a pattern, and the first mistake with its place | matching |
| syntax/skim | going over source without a tree, for a preview and after a mistake: where a pattern can begin, and where a template ends | the tree |
| syntax/pattern | a literal of the source: its token, and the report of a mistake | the grammar of a pattern |

**Operations.** They are constants of `types/operations` with the family `pattern`. The first input is what stands in front of the member. `create RegExp` has none.

| Constant | Inputs | Result | Can fail |
| --- | --- | --- | --- |
| `builtRegExp` | text, or text and flags | `RegExp` | yes: a wrong pattern or a wrong flag |
| `builtTest` | `RegExp`, text | `boolean` | no |
| `builtMatch` | `RegExp`, text, or with a position | `Match` or `null` | with a position: it can belong to another text |
| `builtMatches` | `RegExp`, text | `Sequence<Match>` | no |
| `builtSwap`, `builtSwapAll` | text, `RegExp`, text | text | no |
| `builtRewrite`, `builtRewriteAll` | text, `RegExp`, function from `Match` to text | text | yes: if the function fails |
| `builtDivide` | text, `RegExp` | `string[]` | no |
| `builtMatchText`, `builtMatchStart`, `builtMatchEnd` | `Match` | text, position, position | no |
| `builtGroup`, `builtGroupStart`, `builtGroupEnd` | `Match`, number | text, position, position, or `null` | yes: there is no such group |
| `builtNamed`, `builtNamedStart`, `builtNamedEnd` | `Match`, name | the same | yes |

All inputs are lent for reading, except the number of a group, which is given. The function of `builtRewrite` is called during the operation, on the same thread, and is not kept. The effect `calls` of the constant says it, and only the check of threads needs it: the operation runs what the function runs. What it calls can change nothing that the operation has lent, by the rules for every call. The result of `builtMatches` owns its text and its pattern, so it holds no loan. It is an ordinary sequence, and `Advance` asks it for the next match.

**How a program gets the reader.** The reader is `src/patterns`, a part of the compiler that knows nothing of the rest of it: a text goes in, and a mistake or nothing comes out. The compiler calls it for a literal. For `new RegExp` the core has the operation `builtRegExp`, and what it does is work of the target. A target compiles `src/patterns` with itself, once, when the target is built, and delivers the result as a module of its runtime. That module is linked only into a program that contains `builtRegExp`. So the text of the reader exists once, no target writes its own, and a program with literals alone has no reader. The messages of the mistakes are those of the reader.

**What the reader limits.** Groups are nested at most 256 deep, and a pattern has at most 32767 groups. More is a mistake in the pattern, with this reason, in every place and on every platform. Without this an engine could refuse at run time what the compiler has accepted.

## 4. JavaScript

- Each different literal with its flags is one private object of the engine in a module, made when the module is loaded. `new RegExp` makes its object when it runs, and no list keeps it. Both are made with the flags of the program and `d`, `g` and `u`. An operation that needs no groups, such as `test`, can use a second object without `d`, if that is measured to be faster. No operation gives the object to a program.
- The runtime sets `lastIndex` immediately before each `exec`, copies everything that it needs from the result, and moves its own place on before it calls code of the program or gives a match to it. Nothing is read from the object in a later step, also not after an error. So a pattern can be used inside of its own callback and by several loops in turns. Each worker has its own objects.
- `by` as a text is put in directly, and not through `replace` of JavaScript, where `$&` has a meaning.
- This holds for programs in Tsonic. JavaScript code in the same process can still see the old static fields such as `RegExp.$1`.
- Positions of the engine are those of `Position` on this platform, so nothing is converted.

## 5. Other platforms

Each other target has an engine of its own that is written for its platform. It works on the units that a text has there, for example UTF-16 on .NET and bytes on Mojo. All of them have the same reader for the grammar (section 3). Each has the tables of Unicode 17.0 itself and asks no platform for them. The tests of an engine run each pattern of a common list, and random ones, on JavaScript and on the platform, and compare matches, groups and positions. A program without patterns does not contain the engine. Until it exists, a target reports the first pattern of a program as not supported, with its place.

## 6. Proof

1. `a / b / c`, `a /= b`, `x = /=/`, `(a) / b`, `a++ / b`, `return /a/.test(t)`, `/[/]/`, `/\//`, a comment behind a pattern, `/\\/`, `/[\]/]/`, a line break behind a backslash, `/a/i2`, `/a/_`, `/a/π`. Patterns inside of templates: `/\d/`, `/[}]/`, also in a template inside of a template. `n < (/>(x)/.test(t) ? 1 : 0)`, and `ok ? (x): boolean => /\d/.test(x) : other`.
2. The syntax cases of test262 for the flag `u`, as accepted or refused patterns.
3. Matches: `^(a?){2}b$`, `(a(b)?)+` on `aba` with `null` for group 2, `^(?:|a)*$`, looking behind, a reference to a group that took no part, empty matches around `😀`, `i` with letters outside of ASCII.
4. `find` twice with one pattern, a pattern used in its own callback, a callback that throws and the next use, two loops over `findAll` in turns.
5. `by` with `$&`, the results of `split` and of empty matches in section 2, a group outside of its match, a position of another text.
6. `(?i:a)` and one name twice are refused in a literal and in `new RegExp`, also on an engine that knows them.
7. The comparison of platforms writes down the engine and its Unicode version.
