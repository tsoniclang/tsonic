# 16. Our libraries

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md)

State: proposed, with the reviews of Codex (A-388 to A-391). Nothing in this file is built.

## 1. What they are

Two groups of modules. A program that uses only these and its own files needs no change for another target.

| Group | Names | Who has the name on JavaScript | On every other target |
| --- | --- | --- | --- |
| Node | `node:fs`, `node:path`, `node:process`, `node:os`, `node:crypto` | nobody, so the target gives Node's own modules | a library with the name `node:` |
| Ours | `std/text`, `std/bytes`, `std/list`, `std/map`, `std/number`, `std/pattern`, `std/json` | a library with these names | a library with these names |

- **They are ordinary Tsonic packages** (part 13, section 6). No target and no compiler knows them. Anybody can publish another library with the same names, and a project installs that one instead.
- **One library for each platform.** The one for .NET is written on `System.IO`, the one for Mojo on `std.os`. No library contains code for two platforms. What needs no platform, such as reading JSON, is a library in Tsonic for all with a name of its own, `stdbase`. Each `std` passes it on: `export { … } from "stdbase/json"`. So a project installs one library.
- **Names.** `node:` is the spelling that Node has, so a line with an import can be copied from a program for Node. Our own library is called `std`. It is installed like any other. Names that begin with `tsonic/` belong to the language and are never used by a library, also not by one of ours (part 13, section 6).

## 2. Rules

1. **For `node:` the standard is Node**, in the types with which the target js describes it (part 14). A library for another platform gives the functions that it has with exactly these types and this meaning. There is no second set of types for them.
2. A function of Node that has no form in Tsonic is missing on every target. What it does is then in one of our own modules, if a program needs it.
3. A library can have fewer functions than Node. An import of one that is missing is an error at the import. On JavaScript everything is there that can be described, also `node:http`.
4. The common functions have one set of tests, published for everybody who writes such a library. It runs on every target, and on JavaScript against Node itself.
5. A value costs what it costs in the platform. A list is a list of the platform or an equally fast one. No function copies a text or a list without need.
6. Texts have the form of the target: UTF-16 on JavaScript and .NET, UTF-8 on Mojo and Rust. No program can see which one, see section 3.
7. `std/pattern` has a defined set of forms for regular expressions. On JavaScript the engine of the platform does the work. A target whose engine means something else needs its own.

## 3. Places in a text

In `"a😀b"` the `b` is at 3 in UTF-16, at 5 in UTF-8, and it is the third character. A place as a number would be different on each target, and a fixed unit would make every text operation slow on the targets that use another one. So a place is a type of its own, and it knows its text:

    const open = find(start(text), "{{");              // Range | null
    if (open !== null) {
        const close = find(open.end, "}}");            // searches from there on
        if (close !== null) print(slice(open.end, close.start));
    }

- `Position` in `std/text` is a value of two parts: the text and the place in the units of the target. A program cannot make one from a number or read the number. `Range` has `start` and `end` in one text.
- `start(text)` and `end(text)` give the two ends. `next(p)` and `previous(p)` go one character and give `null` at the end and at the start. `characterAt(p)` is `null` at the end. A character is a Unicode scalar value.
- `find(from, what)` and `findLast(before, what)` search in the text of the position. `matchAt(p, what)` gives the place behind `what`, or `null` if it does not stand there. All groups of `std/pattern` are a `Range`, or `null` if the group took no part.
- **Two positions in one operation** (`slice`, a comparison, the end of a search) must have equal texts. Otherwise the operation fails. Equal means the same contents, as `===` says. So `end("é")` never works with `"abc"`, and two separate texts with the same contents give the same result on every target. For the same object this is one comparison of references.
- A position keeps its text alive. If the compiler can prove that the positions of a function have one text, a backend can keep only the place. That changes no result.
- `Scanner` is for reading a text from front to back: `peek`, `next`, `skip(what)`, `position`. It makes no new object for each character.
- A builder gives a `Mark` for its present end and can go back to it. Going back makes all earlier marks invalid, also the one that was used. An invalid mark and a mark of another builder fail before anything changes. The builder has a token for this, which it replaces when it goes back. `lastCharacter` reads the end without joining.
- Whoever needs a number asks for it: `characterCount(text)`, `byteLength(text)`, `column16(p)` for tools that count in UTF-16. These read the text.
- An empty match goes on one character. At the end it is given once, and then the search ends.

Proof: the same programs with `é`, `😀` and combined characters on every target, a refused case for each operation with two texts, and a measurement of `Scanner` and `find` against code written by hand for the platform.

The compiler does not use this type. Its own positions stay as they are, in UTF-16 on every target (part 1).

## 4. Contents for the first version

What Tsumo and the command line of the compiler need, and no more:

| Module | Functions |
| --- | --- |
| `node:fs` | reading and writing as text and as bytes; `existsSync`, `readdirSync` with kinds and in a fixed order, `statSync`, `lstatSync`, `realpathSync`, `mkdirSync`, `mkdtempSync`, `copyFileSync`, `renameSync`, `rmSync`; making a file only if it does not exist |
| `node:path` | `join`, `resolve`, `dirname`, `basename`, `extname`, `relative`, `normalize`, `isAbsolute`, with the separators and drives of the computer |
| `node:process` | `argv`, `env`, `cwd`, writing to the output and the error output, `exitCode`. It is set and not carried out at once, so that cleanup still runs. |
| `node:os` | `tmpdir`, `EOL`, the number of processors |
| `node:crypto` | hashes: SHA-256, SHA-384, SHA-512, MD5 |
| `std/text` | section 3; cut, find, join, a builder, classes of characters, upper and lower case without a language, two orders: by character and by the rules of Unicode |
| `std/bytes` | `Bytes`, UTF-8, Base64, hexadecimal |
| `std/list` | `List<T>`, `Indexed<T>`, for values and for owners that can be dropped |
| `std/map` | `Map<K, V>`, `Indexed<Entry<K, V>>` in the order of insertion. The entries are stored, so an item is a real loan. A key is a text, an integer or a truth value. Replacing gives the old value back. Removing keeps the order and costs a pass over the later entries. |
| `std/number` | text to number and back, rounding, roots |
| `std/pattern` | find, all matches, groups, replace |
| `std/json` | read and write a tree of JSON: members in their order, a double name is an error, numbers without loss, limits for size and depth, errors with a place, output that is always the same |

Later, each with a design of its own: `node:http`, asynchronous files, streams, processes, dates.

`Date` and formatting for a language belong to no module yet. Tsumo has its own code for them.

While a loan of an element or a loop lives, no change of the list or the map is accepted. Values that must be finished cannot be stored, because the end of a collection could not finish them.

**What Node's own types allow** (read by Codex in `@types/node` 25.9.1, A-391). `node:path` fits completely. The common functions of the other four fit with the general forms of part 14, section 7: several signatures, a fixed list of values, options as a class, values that a module exports. Without these forms even simple calls such as `readFileSync(path, "utf8")` would be left out.

Different from Node or missing there, and so in `std`: strict UTF-8, a limit for the size, a fixed order of the names in a folder, a folder to start from. A `Buffer` is a handle that can be passed on, for example to a hash. A copy makes `Bytes` of it.

What only a website needs stays in Tsumo, written in Tsonic: names of entities, encoding of addresses, formats of numbers and dates.

## 5. Use

- **Tsumo** replaces its folder `native` by these libraries. Its places in texts become `Position`. That also corrects code that today can cut an emoji in two, for example in addresses. Pictures are read as `Bytes` and no longer as text. Highlighting of code stays a file for each target.
- **The command line** of the compiler (part 13, section 9) uses only these libraries.
- The 11 modules that the frontend itself needs are declared in `tsonic/src/platform` (part 13, section 9). No library uses them, and they use no library.

## 6. Places

Not in `tsonic` and not in the repository of a target. Proposed repositories:

| Repository | Contents |
| --- | --- |
| `libs` | `stdbase`, and the tests for all platforms. They also compare the names and types of `std` between platforms. |
| `libs-js` | `std` for JavaScript |
| `libs-cil`, `libs-mojo`, `libs-rust` | `std` and `node:` for the other platforms. Later, each with its backend. |
