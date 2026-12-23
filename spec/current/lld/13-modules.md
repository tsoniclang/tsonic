# 13. Modules, libraries and targets

[Design index](README.md) · [Compiler stages](../HLD.md) · [Language](../LANGUAGE.md) · [External declarations](../BOUNDARIES.md)

State: proposed. Nothing in this file is built. Section 11 lists what is still to be decided or measured.

How an import finds its module, how one program has different files for different targets, and how the types of a library of the platform reach the checker. The rules hold for every target and every library. No library and no target has a rule of its own.

## 1. Terms

| Term | Meaning |
| --- | --- |
| package | a folder with Tsonic sources and a name. The project that is compiled is a package. A library written in Tsonic is a package. Both have the same form. |
| target | what a backend produces code for. It has a short name, for example `js` or `cil`. |
| module | one source, identified by (package, logical path) |
| logical path | the path of a file below `src` or below `targets/<target>`, for example `text/render.ts` |
| library name | the text of an import that does not start with `./` or `../` |
| described module | a module without a file. A target describes it in memory from the library of the platform. |
| native file | a file in a language of the platform that implements external declarations |

## 2. Principles

1. **The compiler gives no meaning to a library name.** It does not split it, compare its beginning or know one of them. Only the modules of the language itself (`names/standard`) are known by name.
2. **The checker knows one kind of input:** Tsonic source with rules for its external declarations. It cannot see whether a module is a file or was described.
3. **A library adapts to Tsonic.** What has no form in Tsonic is left out of a description, with a reason. The language gets no feature for a library.
4. **A target finds and describes. It does not check, and it does not change a rule.**
5. **Every question has one answer.** Two possible answers are an error. There is no order of preference between them and no second attempt.
6. **Nothing is generated into a project.** A description exists while the compiler runs. A cache is not part of the project and can be deleted at any time.

## 3. Form of a package

    package.json              name, version, and the field "tsonic"
    src/                      modules for all targets
    targets/<target>/         modules and native files for one target

    "tsonic": { "targets": ["js", "cil"], "main": "main.ts" }

| Rule | |
| --- | --- |
| P1 | `targets` lists the targets that the package is made for. It is checked for these and can be used for these only. |
| P2 | `main` is the module with the function `main`. A library has no `main`. Its module `index.ts` answers to the name of the package, and `part.ts` to the name followed by `/part`. |
| P3 | Versions of libraries are in the file that the platform has for them: `package.json`, `.csproj`, `pixi.toml`, `Cargo.toml`. A Tsonic source and the field `tsonic` never contain a version of a library. |
| P4 | A folder in `targets` whose name is not in the list is an error. |

## 4. The file of a module

For the target `t` and the logical path `p`:

| Files | Module in force | Condition |
| --- | --- | --- |
| only `src/p` | `src/p` | |
| `src/p` and `targets/t/p` | `targets/t/p` | it fits the form of `src/p`, see below |
| only `targets/t/p` | `targets/t/p` | only modules in `targets/t` import it (LINK09) |
| none | | LINK01 |

The identity of the module does not contain the folder. A relative import starts at the logical path of its module. So `./helper.ts` means the same in `src/a.ts` and in `targets/js/a.ts`.

**Form.** The exported names of `src/p` with their kinds, types and rules. `targets/t/p` must have the same exports with the same types, parameter by parameter, including access, origins and bounds. Exported classes are compared by their public members. It may not have more or fewer. A difference is LINK08 at the export in the file of the target, related to the one in `src`.

If a file of the target is in force, only the headers of `src/p` are resolved, not its bodies. A library name that only its bodies use is not asked for.

**Native files.** A module in force can contain external declarations (`declare function`). They are implemented by the native file of the same logical path in `targets/t`, with an ending that the target names, for example `.mjs` or `.cs`. A missing file or a missing function is an error of the target at the declaration.

| Case | `src` | `targets/js` | `targets/cil` |
| --- | --- | --- | --- |
| same code everywhere | `path.ts` | | |
| own code on one target | `sort.ts` | | `sort.ts` |
| own code on every target | `markdown.ts` with `declare function` | `markdown.ts` | `markdown.ts` |
| native code on every target | `render.ts` with `declare function` | `render.mjs` | `render.cs` |

There is no fifth case, and no list of replacements in a configuration file.

## 5. Imports

| Rule | |
| --- | --- |
| N1 | A path starts with `./` or `../` and ends with `.ts` or `.js`. Both endings mean the module `.ts`, and both give the same module. `.ts` is the form in our own code. |
| N2 | A path stays inside its package. |
| N3 | A module of the language is found by `names/standard` and is never asked for. |
| N4 | Every other text is a library name, in the spelling of the platform. It is passed on unchanged. |
| N5 | `import { a }`, `import { a as b }`, `import type`, `export { a } from` and `import * as n` work for paths and for library names. |
| N6 | `import * as n` makes `n` a name for a module, not a value. It can stand only before a point: `n.read()`, `n.File`. It has no type and cannot be passed on (BODY05). It costs nothing when the program runs. |
| N7 | An import runs nothing. `import "x"` does not exist. |

## 6. Finding a library name

The answer depends on (package that asks, name, target). It is asked for once and holds for the whole compilation. Two packages can get different answers for the same name, for example two versions.

| Source of an answer | Finds | Same for all targets |
| --- | --- | --- |
| Tsonic packages | a package with the field `tsonic`: the shared libraries that come with the backend, and packages that the project has installed | yes |
| the target | a library of the platform, from the files of P3 | no |

Both are asked. No answer is LINK07 with the reasons that both give, for example "not in node_modules". Two answers are LINK02 with both places. A shared library can state a prefix for its names instead of a package name. `node:` is the prefix of one of them. The compiler and the targets treat it like any other.

**A shared library is a package.** It follows sections 3 and 4 and has no other rights. Its `src` is the same for all targets, so its names and types are too.

## 7. Collecting

A stage before the check. The compiler says what it needs, and the caller supplies it.

    sources -> requests -> caller adds modules -> requests -> ... -> no request -> check

    export class WantedRow {
        readonly instance: string;      // the package that asks
        readonly module: string;        // the first module that asks
        readonly start: uint32;         // the import in it
        readonly specifier: string;
        readonly path: string | null;   // the logical path, or null for a library name
        readonly names: List<string>;   // the exports that are used, sorted
    }

    export function wanted(project: mut<SourceProject>): List<WantedRow>;
    export function answerUnknown(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void;

- `wanted` parses only modules that were added since the last call and keeps the result for the check. No source is parsed twice.
- The rows have the order of the modules and of the imports in them. The same project gives the same rows.
- For `import * as n` the names are those that stand behind `n.`.
- A request can come back with more names, if a module that was added later uses them. The caller then replaces the described module by a larger one. Names never disappear, so this ends.
- The caller answers with `addModule` and `mapModule`, or with `answerUnknown`. The compiler reads no file and calls no function of the caller.
- `checkSource` on a project with open requests reports them as LINK01 or LINK07.

## 8. Describing a library

A target implements one function. It is the whole interface between a target and the check:

    describe(name, from, exports) -> Unknown(reason) | Description

    Description
        identity      the library and its version, for messages and for a cache
        source        Tsonic text: classes, interfaces, functions, type aliases, constants
        exceptions    rules that differ from the standard ones of section 9
        links         for each external declaration what implements it. Only the backend reads this.
        omitted       (export, member or null, reason) for everything that has no form in Tsonic

| Rule | |
| --- | --- |
| D1 | `source` is ordinary Tsonic. It is parsed, named and checked like a file. A finding in it is IN10, a defect of the target, and never a finding of the program. |
| D2 | It contains every name of `exports` that the library has, or `omitted` names it. |
| D3 | Every type in a signature is described, imported from another described module, or a type of the language. |
| D4 | Names keep the spelling of the library. |
| D5 | The use of something in `omitted` is LINK10 at the use, with the reason. |
| D6 | The same library, version and `exports` give the same text. |
| D7 | The target reads the library. It never runs it. |

**How forms are translated:**

| In the library | In the description |
| --- | --- |
| function, static method | function, static method |
| object with identity | a class without public constructor fields that is `ImplicitlyCopyable`: a handle. A copy is the same object. |
| constructor, method | constructor, method |
| property | a method that reads it, and an overload with one parameter that writes it |
| optional or default parameters | overloads |
| a value that can be missing | `T \| null` |
| parameter that the function changes (`ref`, `out`, `&mut`) | `mut<T>` |
| function as an argument | a function type |
| interface | interface |
| base class | the class has the inherited members, and a function converts a handle to the base class |
| generic type or function | the same, with the bounds that Tsonic has |
| a class that a program must derive from | left out: "needs a subclass, write a native file" |
| reflection, dynamic values, pointers, `any` | left out |

**Handles.** A library object can be held in several places, for example a stream by a writer and by the program. Its class has no fields that Tsonic can see, so a copy of the handle has nothing to share or to protect. All rules of ownership stay as they are. A class whose object must be closed can have `@drop` or `@finish` only if the target knows that it has one owner. It is then not copyable.

## 9. Standard rules for external declarations

A contract does not have to be written. The declaration gives the rules, and they are the careful ones:

| Fact | Standard | Reason |
| --- | --- | --- |
| can fail | yes | |
| calls back | yes, at any time | |
| thread | the one that calls | |
| parameter `T`, `borrow<T>` | not changed and not kept | |
| parameter `mut<T>` | replaced, on success and on failure; not kept | `mut` allows no less |
| parameter `owned<T>` | kept | the caller has given it away |
| parameter that is copied when it is passed | kept | the copy belongs to the callee |
| function type | called during the call. With `owned` it is kept and called at any time. | |

The declaration is a promise of who wrote it. A native function that keeps an object has to take it as `owned`, or as a handle. A target that does not know whether a function keeps an object that is not a handle describes the parameter as `owned`.

**Exceptions** state something better than the standard, such as "cannot fail", or a condition that needs `unsafe`. A target gives them with the description. For a native file they are in `<name>.rules.json` beside the declaration, with one row for each function by name and position among its overloads. They replace the offsets and the copied text of the contract file of today.

`signatures/external` makes the standard rules from the header. One place decides, for native files and for descriptions.

## 10. Files

**tsonic/src**, relative to `src`:

| File | Owns | Excludes |
| --- | --- | --- |
| project/wanted | requests: modules that are missing, with the names used | finding them |
| project/answers | descriptions that were added: exceptions, omitted members, unknown names | reading a library |
| names/relative | paths with both endings (changed) | library names |
| names/namespaces | `import * as`: names behind a point | a value for a module |
| names/closure | reads the parsed files of the collecting stage (changed) | parsing |
| signatures/form | compares a file of a target with its form | choosing the file |
| signatures/external | standard rules from a header (changed) | |

`ExternalSite` and every key of an external declaration contain the package. Today they contain only the module, and two packages with a module of the same name get each other's functions.

**tsonic/command**, new. JavaScript modules for the command line of every backend. They read files. Nothing in `src` imports them.

| File | Owns |
| --- | --- |
| command/package.mjs | the form of a package, P1 to P4 |
| command/files.mjs | the file of a module, section 4 |
| command/libraries.mjs | finding a name, section 6 |
| command/collect.mjs | the loop of section 7 |
| command/target.mjs | the interface of section 8 and the check of an answer |

**A backend** adds a folder `libraries` beside `src`: `describe` and the readers for its platform. It imports nothing from `src`, and `src` nothing from it. For JavaScript: `packages.mjs` finds a package, `types.mjs` reads `.d.ts`, `forms.mjs` translates, `links.mjs` makes the links.

**Tests that keep it generic:**
1. No text in `tsonic/src` and `tsonic/command` contains the name or the prefix of a library or a target. The architecture test has the list.
2. The tests of sections 4 to 9 use an invented target and invented libraries. They run without a backend.
3. Every backend passes the same set of tests for `describe`: D1 to D7 with a small library of its platform.
4. A shared library has the same names and types on every target. The build of the library compares them.

## 11. Codes, and what is open

| Code | Rule |
| --- | --- |
| LINK07 | no package and no library of the target has this name |
| LINK08 | the file of the target does not have the form of the file in `src` |
| LINK09 | a module for one target is imported by a module for all targets |
| LINK10 | the library has this name, but it has no form in Tsonic |
| IN10 | the answer of a target is not valid |

**Tried with the compiler of today** (prototypes outside the repository): a project and a library with files for two targets; library names of npm, .NET, Rust and Mojo as texts; described modules in memory with classes, methods and constructors; a handle held by two library objects and one object of the program; C# and CIL in one NativeAOT program. The second target was a stand-in that ran on JavaScript.

**To decide:**
1. The prefix of the shared library for text, lists and maps.
2. On JavaScript, whether `"fs"` without a prefix is Node's own module.
3. Whether Tsonic packages are installed from npm for every target.

**To measure before this is agreed:**
1. The time to check a large description. `System.IO.File` leads to about 320 types with 6,900 members.
2. How much of ten common npm packages can be described.
3. Whether a described class needs external methods in the language, or whether a class around external functions costs nothing after emission.
4. What Mojo and Rust packages say about their types.

## 12. Changes to the specification

- LANGUAGE, project and names, 2 and 3: both endings, library names, `import * as`, the collecting stage. The sentence "no host-loader fallback or filesystem search" stays.
- BOUNDARIES, input: the declaration gives the standard rules, and a contract states exceptions. A declaration without an implementer is still refused.
- Handbook: modules, external functions, targets, restrictions.
