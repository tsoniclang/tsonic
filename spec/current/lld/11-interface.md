# 11. Interface of the compiler

[Design index](README.md) · [Compiler stages](../HLD.md) · [Source to signatures](01-source-to-signatures.md)

What a caller of the compiler can do: describe a project, check it, and read the result. The caller is a program in JavaScript, for example a command line, or a test written in Tsonic. Both use the same project type.

## 1. Files

File names are relative to `src` and omit `.ts`.

| File | Owns | Excludes |
| --- | --- | --- |
| public/check | `Check`, made from a program, an issue, diagnostics or a limit | running a stage |
| public/issue | `IssueRow` | checking an input |
| public/diagnostic | `DiagnosticRow`, `SiteRow` | choosing or sorting findings |
| public/limit | `LimitRow`, `TrailRow` | charging |
| public/program | `ModuleRow`, `EntryRow` | anything else about a program |

`index.ts` holds all functions that JavaScript can call. Their inputs and results are numbers, texts, truth values, bytes, and objects of the functions before.

These files of [part 1](01-source-to-signatures.md) belong to the interface:
- `project/input-data` holds `SourceProject`, `SourceInput`, `ModuleContract` and `ContractOperation`: what the caller wrote, not checked.
- `project/input` and `project/contracts` admit it.
- `source/project`, `source/limits`, `source/parameter`, `source/external`, `source/provider-effects`, `diagnostics/diagnostics`, `diagnostics/input`, `diagnostics/location` and `diagnostics/refusal` hold records with readonly fields.

`public` comes after `project` in the order of folders. Only `index.ts` imports it.

## 2. No protected records

An object of the interface is an ordinary class with readonly fields. No object checks that it is real, because the language cannot express this for another target. A caller in JavaScript gets objects only from functions of `index.ts`. What such a caller can do wrong is reported:

| Wrong | Reported |
| --- | --- |
| no project: `null` | IN01 `project` |
| no limits, or one group missing | IN01 `limits` or `evaluation`. A project starts without limits. |
| no root, or more than one for an application | IN01 `root` |
| a flag that is not a truth value, a number that is not a `uint32`, a text that is empty, a list that is not bytes | the code and the field of the wrong input |
| a contract for another module, another text, offsets out of order, an unknown name of an effect | IN09 with the key of the module |

A number from outside is checked once, in `project/input` and `project/contracts`, before anything uses it. These are the ten limits and the position of an operation. The functions of the platform return only numbers that fit their declared type. So no other file asks whether a `uint32` is one ([high-level design](../HLD.md), code rule 4). A test of a range stays where the type does not give it, such as a position below the length of a list.

**Differences from 0.2.0.** The cases stay in the inventory of the comparison and are marked as intended:
1. An object that no function of `index.ts` returned is outside the contract. A copy with the same fields, such as `{ ...project }`, is the same data and gives the same result. 0.2.0 reports IN01. Absence is `null`. A missing argument, `undefined`, or an object without these fields is an error in the calling program, and JavaScript throws a `TypeError`. `host.d.ts` does not accept it. 0.2.0 reports IN01 here as well.
2. A row that is not a row (IN03 `row`), and an object of another kind as key or mapping, cannot be written, because the functions take texts.

## 3. Input

    export class SourceProject {
        readonly application: boolean;
        readonly prelude: boolean;
        limits: InputLimits;
        inputs: List<SourceInput>;
        roots: List<ModuleKey>;
        mappings: List<Route>;
    }

The lists grow while the caller describes the project. `checkSource` only reads them.

| Class | Fields |
| --- | --- |
| `ModuleKey` | instance, module. Two keys are equal if both texts are equal. |
| `SourceInput` | key, paths: `SourcePaths(logical, diagnostic)`, bytes: InputBytes, contract: `ModuleContract` or null |
| `ModuleContract` | key, revision, text, operations |
| `ContractOperation` | start, mayFail, independent, reentrant, obligation, parameters: `List<ParameterRule \| null>` |
| `InputLimits` | source, analysis, evaluation: each a group with its limits as fields, or null. Admission makes `ProjectLimits` from it, which has no null. |

`Route` is the class of the catalog. A null in `parameters` is a parameter whose description was not valid. Admission reports it as IN09 when it gets to this operation, so the order of errors does not depend on the caller.

A parameter has levels with three values. `Write` and `Callback` in `source/provider-effects` know their names, and `writeNamed(name)` and `callbackNamed(name)` find the value for a name, or null. No other file compares these names. `parameterNamed(normal, failure, retained, callback)` in `source/parameter` makes a rule of them. `conditioned(rule, name, obligation)` in `source/parameter` returns the rule with the condition of that name, or null.

Keys of roots and mappings are texts, not positions, because a root that is missing (IN06) and a mapping to nothing (IN08) are errors that admission reports.

### Functions of `index` for the input

| Function | Does |
| --- | --- |
| `createProject(application, prelude)` | a project without modules and limits |
| `limitSource(project, modules, bytes, nodes, diagnostics)`, `limitAnalysis(project, depth, work, instances)`, `limitEvaluation(project, steps, frames, bytes)` | sets one group of limits |
| `addModule(project, instance, module, bytes)` | adds a module. Both paths are the name of the module. |
| `nameModule(project, logical, diagnostic)` | other paths for the last module |
| `addRoot(project, instance, module)` | adds a root. An application has exactly one. |
| `mapModule(project, owner, specifier, instance, module)` | adds a mapping |
| `addContract(project, instance, module, revision, text)` | the contract of the last module. The key says for which module it was written. |
| `addOperation(project, start, mayFail, independent, reentrant)` | adds an operation to the last contract |
| `addParameter(project, normal, failure, retained, callback)` | adds a parameter to the last operation |
| `requireCondition(project, condition, obligation)` | the condition of the last parameter |
| `requireObligation(project, obligation)` | the obligation of the last operation |

"The last" keeps every function below six inputs and lets a caller write a project from top to bottom. A call without such a row, for example `addOperation` before `addContract`, is an error of the caller and throws.

Bytes are viewed, not copied, until admission decodes them. A caller must not change them before `checkSource` returns.

## 4. Result

`checkProject(project): Outcome` in `project/check` runs the compiler (LLD 02). `checkSource(project: SourceProject | null): Check` calls it and makes rows. The rows contain only texts, numbers, truth values, null and lists of rows. A caller reads fields and needs no function for each of them.

    export class Check {
        readonly program: Program | null;
        readonly issue: IssueRow | null;
        readonly diagnostics: List<DiagnosticRow>;
        readonly limit: LimitRow | null;
    }

Exactly one of the four is present, where present means not empty for `diagnostics`. This is the only place that has several fields for one choice: JavaScript cannot see which class of a union it has. `bootstrap/host.d.ts` declares it as a union of four shapes, so TypeScript finds a program only where there is one.

| Row | Fields |
| --- | --- |
| `IssueRow` | code, field, instance or null, module or null, path or null |
| `DiagnosticRow` | code, site, spelling or null, production or null, expected, actual (each text, number or null), related: `List<SiteRow>` |
| `SiteRow` | instance, module, path, line, column, start, end |
| `LimitRow` | kind, dimension, used, requested, ceiling, operation, trail: `List<TrailRow>`. `requested` can be larger than a `uint32`. |
| `TrailRow` | instance, module, start, end, each or null. The first one is the place where the limit was reached, the next ones are the requests that led there. |

Rows are made once, after the check. A check with 10000 diagnostics makes 10000 rows.

`Program` is opaque for JavaScript. It is passed to the functions of a backend. Two functions show what a caller has to choose from:

| Function | Result |
| --- | --- |
| `programModules(program)` | `ModuleRow { instance, module, path }` in the order of `Program`. The position is what a backend takes as root. |
| `programEntries(program)` | `EntryRow { root, name }`, with the position of the root |

The entries of a library are the exported functions of its roots that have a body and no type parameters, each with every declaration of its family. A generic function has no instance of its own. An external operation has no body: it is what the library asks for and not what it offers. A module that exports it gives it to other modules, and a backend finds it in `externals()` where a body uses it.

## 5. Tests

- `test/project/input`: every case of section 2 and of IN01 to IN09, their order, budgets, and byte views. They run on `admit`, without the driver.
- `test/public/rows`: each `Detail`, each issue and each limit becomes a row with the right fields.
- `test/public/declarations`: `host.d.ts` declares the functions of `index.ts` with the same names and inputs, and the rows with the same fields. It refuses a program as a project, a missing argument, an object without a program, and a path into the package.
- `test/public/check`: the four results, through the driver (from part 2).
- `test/public/guide`: every `js` block of `docs/guide/frontend.md` runs, and prints the `text` block that follows it. The example in `docs/examples` prints what its README shows.
- `test/public/isolated`: a project is checked in a context that has only the language and `TextDecoder`. `isolated.mjs` is the client, and it runs in its own process.

Whole programs with their outcome are [cases](12-cases.md).

## With parts 13 and 14 (not built)

The functions with which a caller answers the collecting stage and describes a library. The names and rows here take the place of `addContract`, `addOperation`, `addParameter`, `requireCondition`, `requireObligation` and of the input `prelude`. There is no second way to give a contract: a function of the platform list, one in a native file and one of a library all state facts about an id.

**Modules**

| Function | Meaning |
| --- | --- |
| `createProject(application, target)` | `target` is the name for messages and for the codes LINK08 and LINK09. The compiler compares it with nothing. |
| `addModule`, `nameModule`, `addRoot`, `mapModule` | as today |
| `addForm(project, instance, module, bytes)` | the file for all targets, when the file of the target is in force. Only its headers are used. |
| `restrictModule(project, instance, module)` | the module exists for this target only (LINK09) |
| `useAmbient(project, instance, specifier, path, start, end)` | an ambient module of a package, with its place in `tsonic.json` for messages |

**Collecting**

    interface WantedRow {
        readonly instance: string;          // the package that asks
        readonly specifier: string;
        readonly path: string | null;       // the logical path, or null for a library name
        readonly names: readonly string[];  // sorted; the exports that are used
        readonly module: string;            // the first place that asks
        readonly start: number;
        readonly end: number;
    }
    wantedModules(project): readonly WantedRow[]
    spelledMembers(project): readonly string[]
    answerUnknown(project, instance, specifier, reason)

A row is there as long as nobody has answered it. An answer is `mapModule`, `addModule` or `answerUnknown`. If more names of a described module are wanted later, its row comes again with all names. So a caller asks a target only when nothing but names of the target is left.

**Descriptions.** A described module is a module like the others. `mapModule` connects a name with it.

| Function | Meaning |
| --- | --- |
| `describeModule(project, instance, module, native, content)` | begins a module without a file. `instance` is the installed library, `native` its name for messages, `content` the state of the library. |
| `declareItem(project, id, native, text)` | one function, constant, interface or alias, or the head of a class |
| `declareMember(project, id, native, text)` | a member of the class that was declared last |
| `referTo(project, name, id)` | in this module, `name` is the type with this id, which can be in another module. The compiler writes the import. |
| `passOn(project, name, id)` | this module exports the declaration with this id under `name` |
| `omitItem(project, owner, name, inputs, reason)` | what was left out. `owner` is the id of the class or `null`, `inputs` the number of inputs or `null`. |
| `nameItem(project, instance, module, name, id)` | gives an id to a declaration in a file, for a native file and for the platform list. `name` is `f`, `f(int32, string)` or `Class.member`. |

**Facts.** Each function states one fact about a subject of an id. A subject is `"whole"`, `"receiver"`, `"result"`, `"input"` or `"type"`. `position` is 0 for the first three.

| Function | Facts |
| --- | --- |
| `stateFact(project, id, subject, position, fact, value)` | those with one closed value: `fails`, `ends`, `keeps`, `accepts`, `reenters`, `category`, `escapes`, `sendable`, `shareable`, `provided`, `open` |
| `stateWrites(project, id, subject, position, success, error)` | `writes` |
| `stateCalls(project, id, position, during, later, repeated, foreign, overlapping)` | `calls` |
| `stateRequires(project, id, position, condition, text)` | `requires`: nothing, a condition that the compiler knows, or a text |
| `stateThread(project, id, position)` | `thread`: that of an input, or any with `null` |
| `stateContains(project, id, kind, position)` | `contains`: once for each part, or once with `"nothing"` |
| `stateRelease(project, id, fails, reachesLoan, required)` | `release` |
| `stateUses(project, id, position, releases, keeps, calls)` | `uses` |
| `stateText`, `stateNumber`, `stateTruth` `(project, id, position, value)` | one more value of `values` |

In the compiler each of them is one class of the union `Fact`. A name that is not known, a fact that does not fit its subject and a double row are IN10, reported by `checkSource`. The table is complete from the start. A fact that the checker does not use yet leaves the declaration out with "not supported yet".

**Links stay with the caller.** The compiler has no use for them: `Program` names the external operation by its id, together with its closed types, and the backend finds the link in its own table. **Reason:** the compiler could only carry them from one side of the backend to the other. This changes part 14, section 2: the answer of a target has links, and the project of the compiler does not.

**Example.** `import { statSync } from "node:fs"` and `.size` in an application for JavaScript, without an installed library `node:`:

    wantedModules  ->  { instance: "app", specifier: "node:fs", path: null, names: ["statSync"], module: "main.ts", … }
    spelledMembers ->  ["size"]

    describeModule(p, "node@26.13.1", "fs", "node:fs", "sha256:…")
    declareItem(p, "fs.statSync(string)", "statSync", "export declare function statSync(path: string): Stats;")
    stateRequires(p, "fs.statSync(string)", null, "nothing", null)
    stateThread(p, "fs.statSync(string)", null)
    declareItem(p, "fs.Stats", "Stats", "export declare class Stats implements ImplicitlyCopyable")
    stateFact(p, "fs.Stats", "whole", 0, "category", "handle")
    stateContains(p, "fs.Stats", "nothing", null)
    declareMember(p, "fs.Stats.size", "size", "size(): float64;")
    stateRequires(p, "fs.Stats.size", null, "nothing", null)
    stateThread(p, "fs.Stats.size", null)
    omitItem(p, null, "statSync", 2, "the options decide between two results")
    mapModule(p, "app", "node:fs", "node@26.13.1", "fs")

Nothing says whether `statSync` can fail, so it can. A call with two inputs is LINK10 with the reason. If `node:fs/promises` is described too and gives the same `Stats`, that module has `referTo(p, "Stats", "fs.Stats")` and no class of its own.
