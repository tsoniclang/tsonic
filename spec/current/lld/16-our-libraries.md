# 16. Libraries of ours, and ambient modules

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md) · [Text and maps](18-text-and-maps.md)

State: agreed with Codex and approved by Jeswin on 2026-12-23. Not built yet. A name or an operation that the text calls proposed can still change, in the design first.

## 1. Three layers

| Layer | Contents | How a program gets it |
| --- | --- | --- |
| language | what the syntax needs, and what must have the full speed of the platform ([part 13](13-modules.md), section 6) | always there, without an import |
| convenience libraries of ours | `node:…` and `js:…` | an import, or ambient |
| all other libraries | anything | an import, or ambient |

There is no standard library of our own beside these. **Reasons:** Tsonic is a language of its own and does not have to be compatible with JavaScript. The basic types belong to the language, because every program needs them and a wrapper in a library would have to be written for each platform. For files, processes and dates, good and well-known names exist already. A third set of names would have to be learned and written, and would say the same.

## 2. `node:` and `js:`

| Name | For JavaScript | For .NET, Mojo and Rust, later |
| --- | --- | --- |
| `node:fs`, `node:path`, `node:process`, `node:os`, `node:crypto` | the library in the repository `node-js`: Tsonic code that calls Node | a library for each platform, for example `node-cil` |
| `js:globals` | the library in the repository `globals-js` | the same, for example `globals-cil` |

- **Each of them is an ordinary library**, also for JavaScript. It is installed, it has the `name` `node:` or `js:` in its `tsonic.json`, and it is found by step 2 of part 13, section 6. The compiler and the targets do not know them. Anybody can publish a library with one of these names, and a project installs that one instead.
- **Reason for a library on JavaScript too** (decided by Jeswin on 2026-12-23): if `node:fs` were Node itself on JavaScript and a library elsewhere, a program could use what the other platforms do not have, and nobody would notice before the first build for them.
- **All libraries with one name offer the same**: the same modules, exports, types and rules. The list is the form of the library for JavaScript. One set of tests runs with each of them, and for `node:` also with Node itself. A function that one platform cannot have is in none of them.
- **Without the library**, `node:fs` on JavaScript is not covered by an installed package, so it goes to the target, and there it is Node's own module with everything that Node has. That is right for a program that is made for JavaScript only. A program for several platforms installs the library.
- The library for JavaScript reaches Node through `"fs"`, `"path"` and so on. These names are not covered by `node:`.
- Each library is for one platform and has a repository of its own (part 13, P6).

**What Node's own types allow** (read by Codex in `@types/node` 25.9.1, A-391). `node:path` fits completely. The common functions of the other four fit with the general forms of part 14, section 7: several signatures, a fixed list of values, options as a class, values that a module exports.

**`js:globals`** has the objects of JavaScript that a program often needs and that the language does not have. The names are those of JavaScript, the rules are those of Tsonic:

| Name | Contents |
| --- | --- |
| `Math` | the functions for `float64`, with a fixed number of inputs. `sqrt`, `floor`, `abs` and the like are exact. `sin`, `exp` and the like can differ in the last digit between platforms. |
| `Date` | a moment that does not change, in milliseconds: now, from parts in UTC, from ISO text with a zone, or a date alone, which means UTC. A date that does not exist gives `null`. |
| `JSON` | `parse` to an owned, finite tree `JsonValue`, and `stringify` of such a tree. `null` in JSON is not the same as a missing member. Members keep their order, a double name is an error, a number keeps its digits until it is asked for, size and depth have limits, and errors have a place. No object of a class is read or made by looking at its fields. |
| `console` | `log`, `error` for a text |
| `encodeURIComponent`, `decodeURIComponent` | for texts. A wrong text is an ordinary error. |

The reader for JSON is one source file in Tsonic without native code. The command line reads `tsonic.json` with it. When a second platform gets this library, the file becomes a library of its own that both use, because Tsonic code alone is for every platform.

It is written in Tsonic with a small native file. A name of the language, such as `Map`, is never in it, so there is one kind of map and one kind of array. `Proxy`, `Reflect`, `eval` and changes of prototypes are not offered. `Promise` is no type of Tsonic: a function of npm that returns one gives a `Task`.

## 3. Ambient modules

An ambient module is one whose exports can be used in every file of a package without an import. Nothing else is different.

    { "main": "src/main.ts", "targets": ["js"], "ambient": ["js:globals", "acme/globals"] }

| Rule | |
| --- | --- |
| M1 | The package that is compiled decides, in its own `tsonic.json`. A library cannot turn it on for others. Otherwise an installation or an update could add names to a program without being seen. |
| M2 | The list has names of modules and not of packages. Any library module can be listed. An author offers one by making a module with the names that are worth it. There is no field for this in the library. |
| M3 | A name is looked up in this order: declared or imported in the file, the language, the ambient modules. |
| M4 | Two ambient modules with the same exported name: LINK02 where the name is used, and not before. An import in the file settles it. |
| M5 | An ambient module that exports a name of the language is an error in `tsonic.json` (LINK02), one for each name. |
| M6 | A module that is not found is LINK07 at its place in `tsonic.json`. So is a path such as `"./own"`: the list has names of libraries. Unknown names of the package are not reported then, because they can be names of this module. |
| M7 | The list holds for this package only, not for the libraries that it uses. |
| M8 | It gives names and nothing more: no members for types that exist, and no code that runs. A name that is not used is not in the output. |

| M9 | A module for one target can be in the list. A file for all targets that uses one of its names has LINK09 at the name. A file for this target can use it. |
| M10 | A file can pass on an ambient name with `export { Math };`, as it can with an imported one. |

**How it is found out.** Each module of the list is asked for even if nothing uses it, with the names of types and values in the files of the package that the file neither imports nor declares at its top, and with all names of the language, for M5. A name of an input or of a local value can be among them, because scopes are known only in the check. A name that one ambient module does not have is no error, it is asked of the others and then reported as unknown. A name after a point is never asked for. An import that is wrong is reported as wrong and is not saved by an ambient name. Two modules that pass on the same declaration are no conflict, and neither is a module that passes on a name of the language under this name. A match that was left out of a description counts for M4 and M5. If it is the only one, its reason is reported at the use (LINK10). Asking for a module makes no import in the output. Only a value that is used does.

**The language** is always ambient, in every package and on every target. It is not in the list and cannot be turned off.

## 4. Use

- **Tsumo** replaces its folder `native`: lists, maps, text and patterns by the language, files and digests by `node:`, numbers by `js:globals`. The table of entities, the addresses and the formats of numbers and dates that Hugo has stay in Tsumo, written in Tsonic. Highlighting of code stays a file for each target.
- **The command line** of the compiler (part 13, section 9) uses `node:fs`, `node:path`, `node:process`, and `JSON` from `js:globals`, which gives a place for each error. Its own code checks the fields.
- The 11 modules that the frontend itself needs are declared in `tsonic/src/platform` (part 13, section 9). No library uses them, and they use no library.
