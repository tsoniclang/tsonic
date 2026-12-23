# 13. Modules, libraries and targets

[Design index](README.md) · [Compiler stages](../HLD.md) · [Language](../LANGUAGE.md) · [External declarations](../BOUNDARIES.md)

State: proposed. Nothing in this file is built. Section 10 lists what is still to be decided or measured.

How an import finds its module, and how one program has different files for different targets. What a target tells the checker about a library is in [part 14](14-descriptions.md). The rules hold for every target and every library. No library and no target has a rule of its own.

## 1. Terms

| Term | Meaning |
| --- | --- |
| package | a folder with Tsonic sources and a name. The project that is compiled is a package. A library written in Tsonic is a package. Both have the same form. |
| target | what a backend produces code for. It has a short name, for example `js` or `cil`. |
| module | one source, identified by (package, logical path) |
| logical path | the path of a file below `src` without the name of a target, for example `text/render.ts` |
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

All languages share one folder. The files of a target stand beside the files that they belong to, not in a folder of their own.

    package.json   app.csproj   pixi.toml   Cargo.toml   tsconfig.json
    src/
        main.ts
        text/
            shared.ts           for all targets
            markdown.ts         what every target offers
            markdown.js.ts      the code for JavaScript
            markdown.cil.ts     the code for .NET
            render.ts           declares a native function
            render.mjs  render.cs  render.mojo  render.rs
    out/<target>/               the output of a build, never edited

    "tsonic": { "main": "src/main.ts", "targets": ["js", "cil"] }

| Rule | |
| --- | --- |
| P1 | `targets` lists the targets that the package is made for. It is checked for these and can be used for these only. |
| P2 | `main` is the module with the function `main`. A library has no `main`. Its module `index.ts` answers to the name of the package, and `part.ts` to the name followed by `/part`. |
| P3 | Versions of libraries are in the file that the platform has for them: `package.json`, `.csproj`, `pixi.toml`, `Cargo.toml`. A Tsonic source and the field `tsonic` never contain a version of a library. |
| P4 | `name.<target>.ts` belongs to a target if `<target>` is in the list. Any other name with a point, such as `name.test.ts`, is an ordinary module. |
| P5 | The project files of the platforms stand in the root of the package, and each tool reads its own. A build writes only below `out/<target>` and where the tool of the platform puts its own files. |

**Configuration.** Everything has a default, and the project can change it in the field `tsonic`:

| Field | Default | Meaning |
| --- | --- | --- |
| `main` | none: a library | the module with the function `main` |
| `targets` | required | a list of names, or an object with settings for each target |
| `source` | `src` | the folder with the sources |
| `files` | `{path}.{target}` | where the file of a target for a module is. Another choice is `{target}/{path}`: `src/cil/text/markdown.ts`. |
| `native` | `{path}` | where a native file is. Another choice is `{target}/{path}`. |
| `output` | `out/{target}` | where a build writes |

    "tsonic": {
        "main": "src/main.ts",
        "targets": { "js": {}, "cil": { "output": "build/dotnet", "project": "app.csproj" } }
    }

- `output` can also be set for one target. What else a target accepts, such as `project`, belongs to its backend.
- A project has one pattern for `files` and one for `native`. So there is still only one place for each file, and no search.
- A field or a placeholder that is not known is an error.
- A relative import always counts from the place where the file is, for every pattern. So Node, TypeScript and Tsonic find the same file.
- Two paths that lead to files of the same module are the same module: from `src/cil/text/markdown.ts` the import `../../text/shared.ts` is `text/shared.ts`.
- P4 speaks of the default pattern. For another pattern the same rule holds for the names that this pattern makes.

**Reason for one folder.** Every tool finds a relative path from the place of the file. With a separate folder `targets/js`, the import `./shared.ts` in a file of the target points to a file that is not there: Node reports ERR_MODULE_NOT_FOUND and TypeScript TS2307. Beside each other the same import works in Node, in an editor and in the compiler, without a setting. Tried with TypeScript 6.0, Node, .NET 11, Mojo 1.0 and Rust 1.98 in one folder.

## 4. The file of a module

For the target `t` and the logical path `p.ts`:

| Files | Module in force | Condition |
| --- | --- | --- |
| only `p.ts` | `p.ts` | |
| `p.ts` and `p.t.ts` | `p.t.ts` | it fits the form of `p.ts`, see below |
| only `p.t.ts` | `p.t.ts` | only modules for `t` import it (LINK09) |
| none | | LINK01 |

The identity of the module is `p.ts` in all cases. An import always writes `./p.ts`. An import of `./p.t.ts` is LINK01 with the name to write instead.

**Form.** The exported names of `p.ts` with their kinds, types and rules. `p.t.ts` must have the same exports with the same types, parameter by parameter, including access, origins and bounds. Exported classes are compared by their public members and by everything that a user can rely on: values of constants, constructors, copying, loans, duty to finish, threads and whether a function can fail. What only a body shows, such as failure, has to be the same or stricter in the file of the target. It may not have more or fewer exports. A difference is LINK08 at the export in the file of the target, related to the one in `p.ts`.

If a file of the target is in force, only the headers of `p.ts` are resolved, not its bodies. A library name that only its bodies use is not asked for.

**Native files.** A module in force can contain external declarations (`declare function`, `declare class`). They are implemented by the native file beside it with the same name and an ending that the target names: `.mjs`, `.cs`, `.mojo`, `.rs`. The build of the target compiles it into the program. A missing file or a missing function is an error of the target at the declaration.

| Case | for all | for one target |
| --- | --- | --- |
| same code everywhere | `path.ts` | |
| own code on one target | `sort.ts` | `sort.cil.ts` |
| own code on every target | `markdown.ts` with declarations | `markdown.js.ts`, `markdown.cil.ts` |
| native code on every target | `render.ts` with declarations | `render.mjs`, `render.cs` |

There is no fifth case, and no list of replacements in a configuration file.

**Editors and tools of the platforms:**

| Tool | What it needs |
| --- | --- |
| TypeScript, VS Code | `"moduleSuffixes": [".js", ""]` in `tsconfig.json`: the editor opens the file of that target. One further `tsconfig.<target>.json` for each other target. |
| .NET, C# in an editor | the `.csproj` takes `src/**/*.cs` and the output for .NET, and leaves out `node_modules` |
| Mojo | `src` as a folder for imports |
| Rust | the crate in `out/rust` refers to the native files with `#[path]`, so they are edited in place |

`tsonic new` writes these files once, and they belong to the project after that. TypeScript does not know the rules of Tsonic nor a name such as `"System.IO"`. An editor shows these correctly only with a language server for Tsonic. That is a later work, and it uses the stage of section 7.

## 5. Imports

| Rule | |
| --- | --- |
| N1 | A path starts with `./` or `../` and ends with `.ts` or `.js`. Both endings mean the module `.ts`, and both give the same module. `.ts` is the form in our own code. |
| N2 | A path stays inside its package. |
| N3 | A module of the language is found by `names/standard` and is never asked for. |
| N4 | Every other text is a library name, in the spelling of the platform. It is passed on unchanged. |
| N5 | `import { a }`, `import { a as b }`, `import type`, `export { a } from` and `import * as n` work for paths and for library names. |
| N6 | `import * as n` makes `n` a name for a module, not a value. It can stand only before a point: `n.read()`, `n.File`. It has no type and cannot be passed on (BODY05). It costs nothing when the program runs. |
| N7 | An import of a Tsonic module runs nothing. `import "x"` does not exist. |

## 6. Finding a library name

The answer depends on (package that asks, name, target). It is asked for once and holds for the whole compilation. Two packages can get different answers for the same name, for example two versions.

| Order | Owner of a name | Same for all targets |
| --- | --- | --- |
| 1 | a Tsonic package: a shared library that comes with the backend, or an installed package with the field `tsonic` | yes |
| 2 | the target, for all names that no Tsonic package has | no |

A Tsonic package says which names it has: its own name, or a prefix. This is known before the first question, so every name has one owner. Two packages with the same name or prefix in the same place are LINK02 before the check. The target never sees a name that has an owner. No owner is LINK07 with the reason, for example "not in node_modules". `node:` is the prefix of one shared library. The compiler and the targets treat it like any other.

**A shared library is a package.** It follows sections 3 and 4 and has no other rights. Its modules for all targets give its names and types, so these are the same everywhere.

## 7. Collecting

A stage before the check. The compiler says what it needs, and the caller supplies it.

    1. sources -> wanted -> files, Tsonic packages -> wanted -> ... until only names of the target are left
    2. all of these at once -> the target -> descriptions
    3. check

    export class WantedModule {
        readonly instance: string;      // the package that asks
        readonly module: string;        // the first module that asks
        readonly start: uint32;         // the import in it
        readonly specifier: string;
        readonly path: string | null;   // the logical path, or null for a library name
        readonly names: List<string>;   // the exports that are used, sorted
    }

    export function wanted(project: mut<SourceProject>): List<WantedModule>;
    export function spelledMembers(project: SourceProject): List<string>;
    export function answerUnknown(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void;

- `wanted` parses only modules that were added since the last call and keeps the result for the check. No source is parsed twice.
- The rows have the order of the modules and of the imports in them. The same project gives the same rows.
- For `import * as n` the names are those that stand behind `n.`. The names of all modules that use a library are put together, also through re-exports, until nothing is added. Every place of use is kept for messages.
- `spelledMembers` gives every name that stands behind a point anywhere in the sources, once and sorted. A member that is not in this list cannot be used by the program. So a target describes only members with these names, and a type with 700 members becomes one with a few. The list is known when step 1 ends, so one question to the target is enough.
- The caller answers with `addModule`, `mapModule` and the functions of part 14, or with `answerUnknown`. The compiler reads no file and calls no function of the caller.
- `checkSource` on a project with open requests reports them as LINK01 or LINK07.

## 8. Building

Two steps. Tsonic translates, and the tool of the platform compiles.

| Target | Before: install libraries | 1. `tsonic build <target>` writes | 2. The tool of the platform |
| --- | --- | --- | --- |
| js | `npm install` | modules in `out/js` | none, Node runs them |
| cil | `dotnet restore` | IL and a project file in `out/cil` | `dotnet publish`, with NativeAOT |
| mojo | `pixi install` | Mojo modules in `out/mojo` | `mojo build` |
| rust | `cargo fetch` | a crate in `out/rust` | `cargo build` |

| Rule | |
| --- | --- |
| B1 | `tsonic build` never compiles the program with the compiler of a platform. To describe a library it can start the tool of the platform that reads it (part 14, section 6). |
| B2 | Native files are compiled in step 2 and in place. They are not copied or changed. The output refers to them. |
| B3 | Settings of a platform stay in its project file. There is no field in `tsonic` for them. |
| B4 | The output is complete: step 2 needs no part of Tsonic except the runtime that the output refers to. |
| B5 | What the check accepted, step 2 has to accept, if the native files of the project are correct and step 2 uses the libraries and options of step 1. Otherwise an error in a file of the output is a defect of the backend or of a description. |
| B6 | Tsonic and Node share the one `package.json` and `node_modules` of the package. The output in `out/js` belongs to the same package, so an import of a library is found from there. No folder below the root has a `package.json`. |

For .NET the `.csproj` in the root is a library with the C# files and the packages from NuGet. The project in `out/cil` refers to it and contains the start of the program. So C# never refers to Tsonic by name: it gets functions as arguments.

## 9. Files

**tsonic/src**, relative to `src`:

| File | Owns | Excludes |
| --- | --- | --- |
| project/wanted | requests: modules that are missing, with the names used | finding them |
| project/answers | unknown names with their reason | reading a library |
| names/relative | paths with both endings (changed) | library names |
| names/namespaces | `import * as`: names behind a point | a value for a module |
| names/closure | reads the parsed files of the collecting stage (changed) | parsing |
| signatures/form | compares a file of a target with its form | choosing the file |

`ExternalSite` and every key of an external declaration contain the package. Today they contain only the module, and two packages with a module of the same name get each other's functions.

**tsonic/command**, new. JavaScript modules for the command line of every backend. They read files. Nothing in `src` imports them.

| File | Owns |
| --- | --- |
| command/package.mjs | the form of a package, P1 to P5 |
| command/files.mjs | the file of a module, section 4 |
| command/libraries.mjs | finding a name, section 6 |
| command/collect.mjs | the loop of section 7 |
| command/target.mjs | the interface of part 14 and the check of an answer |

**A backend** adds a folder `libraries` beside `src`: `describe` and the readers for its platform. It imports nothing from `src`, and `src` nothing from it. For JavaScript: `packages.mjs` finds a package, `types.mjs` reads `.d.ts`, `forms.mjs` translates, `links.mjs` makes the links.

**Tests that keep it generic:**
1. No text in `tsonic/src` and `tsonic/command` contains the name or the prefix of a library or a target. The architecture test has the list.
2. The tests of this part and of part 14 use an invented target and invented libraries. They run without a backend.
3. A shared library has the same names and types on every target. The build of the library compares them.

## 10. Codes, and what is open

| Code | Rule |
| --- | --- |
| LINK07 | no package and no library of the target has this name |
| LINK08 | the file of the target does not have the form of the module for all targets |
| LINK09 | a module for one target is imported by a module for all targets |

**Tried with the compiler of today** (prototypes outside the repository): a project and a library with files for two targets; the layout of section 3 with five tools; library names of npm, .NET, Rust and Mojo as texts; described modules in memory with classes, methods and constructors; a handle held by two library objects and one object of the program; C# and CIL in one NativeAOT program. The second target was a stand-in that ran on JavaScript.

**Decided on 2026-12-23:** files of a target beside each other is the default and can be changed; `tsonic build` only translates.

**To decide:**
1. The prefix of the shared library for text, lists and maps.
2. On JavaScript, whether `"fs"` without a prefix is Node's own module.
3. Whether Tsonic packages are installed from npm for every target.
4. Whether the settings are in `package.json`, as proposed.

## 11. Changes to the specification

- LANGUAGE, project and names, 2 and 3: both endings, library names, `import * as`, the collecting stage. The sentence "no host-loader fallback or filesystem search" stays.
- Handbook: modules, external functions, targets, restrictions.
