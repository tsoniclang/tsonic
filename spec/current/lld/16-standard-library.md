# 16. The standard library

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md)

State: proposed. Nothing in this file is built.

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
6. Texts have the form of the target: UTF-16 on JavaScript and .NET, UTF-8 on Mojo and Rust. A length and a position count its units. A character of ASCII is one unit everywhere, so `start + 2` after `"{{"` is right on every target. Other distances come from `length(text)`. A cut inside of a character fails.
7. `tsonic/pattern` has a defined set of forms for regular expressions. On JavaScript the engine of the platform does the work. A target whose engine means something else needs its own.

## 3. Contents for the first version

What Tsumo and the command line of the compiler need, and no more:

| Module | Functions |
| --- | --- |
| `node:fs` | `readFileSync` as text and as bytes, `writeFileSync`, `existsSync`, `readdirSync`, `statSync`, `mkdirSync`, `copyFileSync`, `rmSync` |
| `node:path` | `join`, `resolve`, `dirname`, `basename`, `extname`, `relative`, `normalize` |
| `node:process` | `argv`, `env`, `cwd`, `exit`, writing to the output and the error output |
| `node:os` | `tmpdir`, `EOL`, the number of processors |
| `node:crypto` | hashes: SHA-256, SHA-384, SHA-512, MD5 |
| `tsonic/text` | length, cut, find, compare, join, builder, upper and lower case, UTF-8, Base64 |
| `tsonic/list`, `tsonic/map` | `List<T>` and `Map<K, V>` for owners and for values, both `Indexed`, with loans of their elements |
| `tsonic/number` | text to number and back, rounding, roots |
| `tsonic/pattern` | find, all matches, groups, replace |
| `tsonic/json` | read and write a tree of JSON |

Later, each with a design of its own: `node:http`, asynchronous files, streams, processes, dates.

`Date` and formatting for a language belong to no module yet. Tsumo has its own code for them.

## 4. Use

- **Tsumo** replaces its folder `native` by this library. Highlighting of code stays a file for each target.
- **The command line** of the compiler (part 13, section 9) uses only this library.
- The 11 modules that the frontend itself needs stay in `tsonic/src/platform`. The library may use them and not the other way round.

## 5. Files and tests

| Folder | Contents |
| --- | --- |
| library/tsonic.json | the names: the prefix `node:`, and each `tsonic/…` module by its full name |
| library/src/node | one module for each module of Node |
| library/src/tsonic | one module for each of our own |
| library/test | the tests that run on every target |

For JavaScript the results of `node:` modules are compared with Node itself, wherever the types allow it.
