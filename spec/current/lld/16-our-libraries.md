# 16. Libraries of ours, and ambient modules

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md) · [Text and maps](18-text-and-maps.md)

State: agreed with Codex and approved by Jeswin on 2026-12-23. Not built yet. A name or an operation that the text calls proposed can still change, in the design first.

## 1. Three layers

| Layer | Contents | How a program gets it |
| --- | --- | --- |
| language | what the syntax needs, and what must have the full speed of the platform ([part 13](13-modules.md), section 6) | always there, without an import |
| convenience libraries of ours | `node:…` and `js:…` | an import, or ambient |
| all other libraries | anything | an import, or ambient |

There is no standard library of our own beside these. **Reasons:** Tsonic is a language of its own and does not have to be compatible with JavaScript. The basic types belong to the language, because every program needs them and a wrapper in a library would have to be written for each platform. For files, processes, regular expressions and dates, good and well-known names exist already. A third set of names would have to be learned and written, and would say the same.

## 2. `node:` and `js:`

| Name | On JavaScript | On another platform |
| --- | --- | --- |
| `node:fs`, `node:path`, `node:process`, `node:os`, `node:crypto` and so on | the target gives Node's own modules, described from their types | an installed library with the name `node:` |
| `js:globals` | the target gives a small module of its own | an installed library with the name `js:` |

- The compiler knows neither of them. They are found with the three steps of part 13, section 6. Anybody can publish a library with one of these names, and a project installs that one instead.
- A library for another platform is written on that platform alone. No library mixes platforms (part 13, P6).
- **For `node:` the standard is Node**, in the types with which the target js describes it. A function of Node that has no form in Tsonic is missing on every target. An import of a missing function is an error at the import.
- One set of tests for the common functions runs on every platform. On JavaScript it runs against Node itself.
- No new repository is needed for JavaScript. The libraries for other platforms come with those platforms, each in its own repository.

**What Node's own types allow** (read by Codex in `@types/node` 25.9.1, A-391). `node:path` fits completely. The common functions of the other four fit with the general forms of part 14, section 7: several signatures, a fixed list of values, options as a class, values that a module exports.

**`js:globals`** has the objects of JavaScript that a program often needs and that the language does not have. The names are those of JavaScript, the rules are those of Tsonic:

| Name | Contents |
| --- | --- |
| `Math` | the functions for `float64`, with a fixed number of inputs. `sqrt`, `floor`, `abs` and the like are exact. `sin`, `exp` and the like can differ in the last digit between platforms. |
| `RegExp` | the flags are given when it is made. `find(text, from)` keeps nothing between two calls and gives a `Match` or `null`. A group is a `Range` with two positions, or `null`. An empty match goes on one character. `replace` takes a text. |
| `Date` | a moment that does not change, in milliseconds: now, from parts in UTC, from ISO text with a zone. A date that does not exist gives `null`. |
| `JSON` | `parse` to an owned, finite tree `JsonValue`, and `stringify` of such a tree. `null` in JSON is not the same as a missing member. Members keep their order, a double name is an error, a number keeps its digits until it is asked for, size and depth have limits, and errors have a place. No object of a class is read or made by looking at its fields. |
| `console` | `log`, `error` for a text |
| `encodeURIComponent`, `decodeURIComponent` | for texts. A wrong text is an ordinary error. |

The reader for JSON is one source file in Tsonic. The command line needs it too, and the build puts it into both.

It is written in Tsonic with a small native file and belongs to the repository `tsonic-js`. A name of the language, such as `Map`, is never in it, so there is one kind of map and one kind of array. `Proxy`, `Reflect`, `eval` and changes of prototypes are not offered. `Promise` is no type of Tsonic: a function of npm that returns one gives a `Task`.

## 3. Ambient modules

An ambient module is one whose exports can be used in every file of a package without an import. Nothing else is different.

    { "main": "src/main.ts", "targets": ["js"], "ambient": ["js:globals", "acme/globals"] }

| Rule | |
| --- | --- |
| M1 | The package that is compiled decides, in its own `tsonic.json`. A library cannot turn it on for others. Otherwise an installation or an update could add names to a program without being seen. |
| M2 | The list has names of modules and not of packages. Any library module can be listed. An author offers one by making a module with the names that are worth it. There is no field for this in the library. |
| M3 | A name is looked up in this order: declared or imported in the file, the language, the ambient modules. |
| M4 | Two ambient modules with the same exported name: LINK02 where the name is used, and not before. An import in the file settles it. |
| M5 | An ambient module that exports a name of the language is an error in `tsonic.json`. |
| M6 | A module that is not found is LINK07 at its place in `tsonic.json`. |
| M7 | The list holds for this package only, not for the libraries that it uses. |
| M8 | It gives names and nothing more: no members for types that exist, and no code that runs. A name that is not used is not in the output. |

**How it is found out.** Each module of the list is asked for even if nothing uses it, with the names that no file declares and with all names of the language, for M5. A name that one ambient module does not have is no error, it is asked of the others and then reported as unknown. A name after a point is never asked for. An import that is wrong is reported as wrong and is not saved by an ambient name. Two modules that pass on the same declaration are no conflict. A match that was left out of a description counts, and its reason is reported. Asking for a module makes no import in the output. Only a value that is used does.

**The language** is always ambient, in every package and on every target. It is not in the list and cannot be turned off.

## 4. Use

- **Tsumo** replaces its folder `native`: lists, maps and text by the language, files and digests by `node:`, patterns and numbers by `js:globals`. The table of entities, the addresses and the formats of numbers and dates that Hugo has stay in Tsumo, written in Tsonic. Highlighting of code stays a file for each target.
- **The command line** of the compiler (part 13, section 9) uses `node:fs`, `node:path` and `node:process`. Its reader for `tsonic.json` is part of it and written in Tsonic, with strict rules and places for errors.
- The 11 modules that the frontend itself needs are declared in `tsonic/src/platform` (part 13, section 9). No library uses them, and they use no library.
