# 11. Interface of the compiler

[Design index](README.md) · [Compiler stages](../HLD.md) · [Source to signatures](01-source-to-signatures.md)

What a caller of the compiler can do: describe a project, check it, and read the result. The caller is a program in JavaScript, for example a command line, or a test written in Tsonic. Both use the same project type.

## 1. Files

File names are relative to `src` and omit `.ts`. Files marked with * exist and change. The others are not written yet.

| File | Owns | Must not do |
| --- | --- | --- |
| index * | all functions that JavaScript can call. Their inputs and results are numbers, texts, truth values, bytes, and objects of the functions before. | checking a rule |
| public/check | `Check`, and the step from `Outcome` to it | running a stage |
| public/issue | `IssueRow` | |
| public/diagnostic | `DiagnosticRow`, `SiteRow` | choosing or sorting findings |
| public/limit | `LimitRow` | |
| public/program | `ModuleRow`, `EntryRow` | |
| project/input-data * | `SourceProject`, `SourceInput`, `ModuleContract`, `ContractOperation`: what the caller wrote, not checked | |
| project/input *, project/contracts * | admission, as in LLD 01 | |
| source/project *, source/limits *, source/parameter *, source/external *, source/provider-effects * | records with readonly fields | |
| diagnostics/diagnostics *, input *, location *, related *, refusal *, site * | records with readonly fields. `related` and `site` are removed: a list of `Location` and the `Charge` itself take their place. | |

`public` comes after `project` in the order of folders. Only `index` imports it. `platform/private` has no user afterwards and is removed.

## 2. No protected records

Before, each object of the interface kept its data in a protected record, and each access checked that the object was real. This was protection against a caller who builds such objects in another way. It cost one accessor for each field and one more class for each record, and the language cannot express it for another target.

Now an object is an ordinary class with readonly fields. A caller in JavaScript gets objects only from functions of `index`. What such a caller can still do wrong is to pass a wrong value: a text that is empty, a number that is not a `uint32`, a flag that is not a truth value, a list that is not bytes. Admission checks exactly this. An object that did not come from the compiler is outside the contract.

IN01 for a missing project or root object and IN03 for a missing row can therefore not occur any more. All other cases of IN01 to IN09 keep their code, their field and their order.

## 3. Input

    export class SourceProject {
        readonly application: boolean;
        readonly prelude: boolean;
        readonly limits: ProjectLimits;
        readonly inputs: List<SourceInput>;
        readonly roots: List<ModuleKey>;
        readonly mappings: List<Route>;
    }

| Class | Fields |
| --- | --- |
| `ModuleKey` | instance, module. Two keys are equal if both texts are equal. |
| `SourceInput` | key, paths: `SourcePaths(logical, diagnostic)`, bytes: InputBytes, contract: `ModuleContract` or null |
| `ModuleContract` | key, revision, text, operations |
| `ContractOperation` | start, mayFail, independent, reentrant, obligation, parameters: `List<ParameterRule \| null>` |
| `ProjectLimits` | source, analysis, evaluation, each with its limits as fields |

`Route` is the class of the catalog. A null in `parameters` is a parameter whose description was not valid. Admission reports it as IN09 when it gets to this operation, so the order of errors does not depend on the caller.

A parameter has levels with three values. `Write` and `Callback` in `source/provider-effects` know their names, and `writeNamed(name)` and `callbackNamed(name)` find the value for a name, or null. No other file compares these names. `conditionNamed(name, obligation)` in `source/parameter` does the same for the condition.

Keys of roots and mappings are texts, not positions, because a root that is missing (IN06) and a mapping to nothing (IN08) are errors that admission reports.

### Functions of `index` for the input

| Function | Does |
| --- | --- |
| `sourceLimits(modules, bytes, nodes, diagnostics)`, `analysisLimits(depth, work, instances)`, `evaluationLimits(steps, frames, bytes)` | one group of limits |
| `createProject(application, prelude, source, analysis, evaluation)` | a project without modules |
| `addModule(project, instance, module, bytes)` | adds a module. Both paths are the name of the module. |
| `nameModule(project, logical, diagnostic)` | other paths for the last module |
| `addRoot(project, instance, module)` | adds a root. An application has exactly one. |
| `mapModule(project, owner, specifier, instance, module)` | adds a mapping |
| `addContract(project, revision, text)` | the contract of the last module |
| `addOperation(project, start, mayFail, independent, reentrant)` | adds an operation to the last contract |
| `addParameter(project, normal, failure, retained, callback)` | adds a parameter to the last operation |
| `requireCondition(project, condition, obligation)` | the condition of the last parameter |
| `requireObligation(project, obligation)` | the obligation of the last operation |

"The last" keeps every function below six inputs and lets a caller write a project from top to bottom. A call without such a row, for example `addOperation` before `addContract`, is an error of the caller and throws.

Bytes are viewed, not copied, until admission decodes them. A caller must not change them before `checkSource` returns.

## 4. Result

`checkProject(project): Outcome` in `project/check` runs the compiler (LLD 02). `checkSource(project): Check` calls it and makes rows. The rows contain only texts, numbers, truth values, null and lists of rows. A caller reads fields and needs no function for each of them.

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

Tools that need types, definitions and selected functions use `SourceFacts` (high-level design, section 8). They are not part of this file.

## 5. Tests

| Test | Shows |
| --- | --- |
| test/project/input | every case of IN01 to IN09, their order, budgets, and byte views. They run on `admit`, without the driver. |
| test/public/rows | each `Detail`, each issue and each limit becomes a row with the right fields |
| test/public/declarations | `host.d.ts` declares the functions of `index` with the same names and inputs, and the rows with the same fields |
| test/public/check | the four results, through the driver (from part 2) |

Old tests that passed an object of a wrong kind are removed, because no function accepts one. Old tests that build a project in Tsonic use the constructors of section 3.

## 6. Open questions

None.
