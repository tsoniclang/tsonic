# 16. The standard library

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md)

State: proposed, with the reviews of Codex (A-388 to A-390). Nothing in this file is built.

## 1. What it is

Two groups of modules that every target has, with the same names and types. A program that uses only these and its own files needs no change for another target.

| Group | Names | Shape |
| --- | --- | --- |
| Node | `node:fs`, `node:path`, `node:process`, `node:os`, `node:crypto` | the functions of Node with the same names, in Tsonic types |
| Tsonic | `tsonic/text`, `tsonic/list`, `tsonic/map`, `tsonic/number`, `tsonic/pattern`, `tsonic/json` | our own |

It is an ordinary Tsonic package (part 13): `src` for all targets, files of a target beside them, no rights of its own. As much as possible is written in Tsonic. `node:path` and `tsonic/json` need nothing of a platform.

**Place.** The folder `library` in the repository `tsonic`. The command line of the compiler is built on it, so a repository of its own would depend on `tsonic` and `tsonic` on it.

All modules of ours have one style of name, `tsonic/…`, like `tsonic/core`, `tsonic/collections` and `tsonic/resources`, which belong to the language and stay as they are. The library lists its names one by one, so no name has two owners.

## 2. Rules

1. The names and the meaning are those of Node. The types are those of Tsonic: exact numbers, `T | null` for what is missing, an `Error` for a failure.
2. What needs a form that Tsonic does not have gets a small different one. The page of the module says so. Example: options are a class and not an object literal.
3. A module contains only functions that every target can fulfil. What only one platform has is imported from that platform.
4. Every function has one set of tests that runs on every target. A target that does not have a module yet says so at the import (LINK07).
5. A value costs what it costs in the platform. A list is a list of the platform or an equally fast one. No function copies a text or a list without need.
6. Texts have the form of the target: UTF-16 on JavaScript and .NET, UTF-8 on Mojo and Rust. No program can see which one, see section 3.
7. `tsonic/pattern` has a defined set of forms for regular expressions. On JavaScript the engine of the platform does the work. A target whose engine means something else needs its own.

## 3. Places in a text

In `"a😀b"` the `b` is at 3 in UTF-16, at 5 in UTF-8, and it is the third character. A place as a number would be different on each target, and a fixed unit would make every text operation slow on the targets that use another one. So a place is a type of its own, and it knows its text:

    const open = find(start(text), "{{");              // Range | null
    if (open !== null) {
        const close = find(open.end, "}}");            // searches from there on
        if (close !== null) print(slice(open.end, close.start));
    }

- `Position` in `tsonic/text` is a value of two parts: the text and the place in the units of the target. A program cannot make one from a number or read the number. `Range` has `start` and `end` in one text.
- `start(text)` and `end(text)` give the two ends. `next(p)` and `previous(p)` go one character and give `null` at the end and at the start. `characterAt(p)` is `null` at the end. A character is a Unicode scalar value.
- `find(from, what)` and `findLast(before, what)` search in the text of the position. `matchAt(p, what)` gives the place behind `what`, or `null` if it does not stand there. All groups of `tsonic/pattern` are a `Range`, or `null` if the group took no part.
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
| `node:fs` | reading and writing as text (strict UTF-8) and as `Bytes`, with a limit for the size; `existsSync`, `readdirSync` with kinds and in a fixed order, `statSync`, `lstatSync`, `realpathSync`, `mkdirSync`, `mkdtempSync`, `copyFileSync`, `renameSync`, `rmSync`; making a file only if it does not exist |
| `node:path` | `join`, `resolve`, `dirname`, `basename`, `extname`, `relative`, `normalize`, `isAbsolute`, with the separators and drives of the computer. `resolve` and `relative` also exist with the folder to start from. |
| `node:process` | `argv` without the program itself, `env`, `cwd`, writing to the output and the error output, and the exit code. It is set and not carried out at once, so that cleanup still runs. |
| `node:os` | `tmpdir`, `EOL`, the number of processors |
| `node:crypto` | hashes: SHA-256, SHA-384, SHA-512, MD5 |
| `tsonic/text` | section 3; cut, find, join, a builder, classes of characters, upper and lower case without a language, two orders: by character and by the rules of Unicode |
| `tsonic/bytes` | `Bytes`, UTF-8, Base64, hexadecimal |
| `tsonic/list` | `List<T>`, `Indexed<T>`, for values and for owners that can be dropped |
| `tsonic/map` | `Map<K, V>`, `Indexed<Entry<K, V>>` in the order of insertion. The entries are stored, so an item is a real loan. A key is a text, an integer or a truth value. Replacing gives the old value back. Removing keeps the order and costs a pass over the later entries. |
| `tsonic/number` | text to number and back, rounding, roots |
| `tsonic/pattern` | find, all matches, groups, replace |
| `tsonic/json` | read and write a tree of JSON: members in their order, a double name is an error, numbers without loss, limits for size and depth, errors with a place, output that is always the same |

Later, each with a design of its own: `node:http`, asynchronous files, streams, processes, dates.

`Date` and formatting for a language belong to no module yet. Tsumo has its own code for them.

While a loan of an element or a loop lives, no change of the list or the map is accepted. Values that must be finished cannot be stored, because the end of a collection could not finish them.

What only a website needs stays in Tsumo, written in Tsonic: names of entities, encoding of addresses, formats of numbers and dates.

## 5. Use

- **Tsumo** replaces its folder `native` by this library. Its places in texts become `Position`. That also corrects code that today can cut an emoji in two, for example in addresses. Pictures are read as `Bytes` and no longer as text. Highlighting of code stays a file for each target.
- **The command line** of the compiler (part 13, section 9) uses only this library.
- The 11 modules that the frontend itself needs stay in `tsonic/src/platform`. The library may use them and not the other way round.

## 6. Files and tests

| Folder | Contents |
| --- | --- |
| library/tsonic.json | the names: the prefix `node:`, and each `tsonic/…` module by its full name |
| library/src/node | one module for each module of Node |
| library/src/tsonic | one module for each of our own |
| library/test | the tests that run on every target |

For JavaScript the results of `node:` modules are compared with Node itself, wherever the types allow it.
