# 11. Interface of the compiler

[Design index](README.md) · [Compiler stages](../HLD.md) · [Source to signatures](01-source-to-signatures.md)

What a caller of the compiler can do: describe a project, check it, and read the result. The caller is a program in JavaScript, for example a command line, or a test written in Tsonic. Both use the same project type.

See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. Files

File names are relative to `src` and omit `.ts`.

| File | Owns | Excludes |
| --- | --- | --- |
| index | The entry functions exposed to the host | Decisions of a checking stage |
| public/check | `Check`, made from a program, an issue, diagnostics or a limit | running a stage |
| public/issue | `IssueRow` | checking an input |
| public/diagnostic | `DiagnosticRow`, `SiteRow`, `TextRow`, `ApplicationRow` | choosing or sorting findings |
| public/limit | `LimitRow`, `TrailRow` | charging |
| public/program | `ModuleRow`, `EntryRow` and the shared failure selection for the command under part 24 | target-specific interpretations of the program |
| public/wanted | `Wanted`, `WantedRow` | collecting |

`index.ts` holds all functions that JavaScript can call. Their inputs and results are numbers, texts, truth values, bytes, and objects of the functions before.

These files of [part 1](01-source-to-signatures.md) belong to the interface:
- `project/input-data` holds `ProjectInput` and its rows: what the caller wrote, not checked.
- `project/input` and `project/descriptions` admit it.
- `source/project`, `source/limits`, `source/facts`, `diagnostics/diagnostics`, `diagnostics/input`, `diagnostics/location` and `diagnostics/refusal` hold records with readonly fields.

`public` comes after `project` in the order of folders. Only `index.ts` imports it.

For one system, `activeModules(project, linux)` is the final source question of [part 13](13-modules.md#7-collecting). The Boolean selects Linux x64 when true or macOS arm64 when false. Repeating a choice or changing it after native description begins is a late input. The same active program supplies the member names and the final check.

## 2. No protected records

An object of the interface is an ordinary class with readonly fields. No object checks that it is real, because the language cannot express this for another target. A caller in JavaScript gets objects only from functions of `index.ts`. What such a caller can do wrong is reported:

| Wrong | Reported |
| --- | --- |
| no limits, or one group missing | IN01 `limits` or `evaluation`. A project starts without limits. |
| no root, or more than one for an application | IN01 `root` |
| a flag that is not a truth value, a number that is not a `uint32`, a text that is empty, a list that is not bytes | the code and the field of the wrong input |
| a description that is double, contradicts itself or names something unknown, and a text that differs from the file | IN10 with the key of the module, the id and the rule |

Check numbers from outside once in `project/input` and `project/descriptions` before using them. These include the ten limits, ambient offsets, omission counts and input, type, result and thread positions. A non-null omission count outside `uint32` gives IN10 `count`. An invalid omitted position gives IN10 `input`. An invalid fact position or input thread gives IN10 for the fact. Check that a value of `stateTruth` is boolean even for an omission, or report IN10 `values`. The functions of the platform return only numbers that fit their declared type. So no other file asks whether a `uint32` is one ([high-level design](../HLD.md), code rule 4). A test of a range stays where the type does not give it, such as a position below the length of a list.

**Input contract.** Keep these cases in the [comparison inventory](12-cases.md#6-whole-projects).
1. An object that no function of `index.ts` returned is outside the contract. A copy with the same fields, such as `{ ...project }`, is the same data and gives the same result. A missing project, `null` or an object without these fields is an error in the calling program, and JavaScript throws a `TypeError`. `host.d.ts` does not accept it.
2. A row that is not a row (IN03 `row`), and an object of another kind as key or mapping, cannot be written, because the functions take texts.

## 3. Input

    export class ProjectInput {
        readonly application: boolean;
        limits: InputLimits;
        inputs: List<SourceInput>;
        roots: List<ModuleKey>;
        providers: List<ModuleKey>;      // private source modules for generated uses
        mappings: List<Route>;
        restrictions: List<ModuleKey>;   // modules for this target only
        refusals: List<Refusal>;         // answerMissing, answerUnknown and answerSeveral
        ambients: List<AmbientInput>;
        descriptions: List<DescribedInput>;  // a described module, or a file whose functions get ids
        statements: List<StatementInput>;
        omitted: List<OmittedRow>;       // what is known of inputs that were left out
        firstDescription: uint32 | null; // mapping count at the first native module, null until then
        private settled: uint32;         // number of source rows already read
        private begun: boolean;
        late: string | null;             // first change after its deadline
    }

The lists grow while the caller describes the project. `SourceProject` holds them together with the state of collecting ([part 13](13-modules.md), section 7). Each question and the check read the rows that were added since the last time.

| Class | Fields |
| --- | --- |
| `ModuleKey` | instance, module. Two keys are equal if both texts are equal. |
| `SourceInput` | key, paths: `SourcePaths(logical, physical, diagnostic)`, bytes: InputBytes, form: boolean |
| `SettingsSpan` | start and end offsets within a settings file |
| `SlashInput` | settings key, specifier, exported, moduleSpan and nameSpan. Both spans are `SettingsSpan` values. |
| `AmbientInput` | settings key, specifier and its start and end positions. A null specifier starts an explicit list. |
| `DescribedInput` | key, native name or null for a file, content, and its items, references and omissions in the order of the caller |
| `StatementInput` | id, name of the fact, and the `Statement` or null if the caller wrote something unknown |
| `InputLimits` | source, analysis, evaluation: each a group with its limits as fields, or null. Admission makes `ProjectLimits` from it, which has no null. |

`Route` is the class of the catalog. A statement that is null is reported as IN10 when admission gets to it, so the order of errors does not depend on the caller. `source/facts` knows the names of all facts and values, and no other file compares them.

Keys of roots and mappings are texts, not positions, because a root that is missing (IN06) and a mapping to nothing (IN08) are errors that admission reports.

### Functions of `index` for the input

| Function | Does |
| --- | --- |
| `createProject(application)` | a project without modules and limits |
| `limitSource(project, modules, bytes, nodes, diagnostics)`, `limitAnalysis(project, depth, work, instances)`, `limitEvaluation(project, steps, frames, bytes)` | sets one group of limits |
| `addModule(project, instance, module, bytes)` | adds a module. All three paths start as the name of the module. |
| `nameModule(project, logical, physical, diagnostic)` | name the last module for lookup, relative imports and display, in that order. Check these labels in this order before the bytes. |
| `addRoot(project, instance, module)` | adds a root. An application has exactly one. |
| `addDriver(project, slot, instance, module, exported)` | Register a [driver input](program/writers.md#entry-and-executor) by its selected export. Reject a repeated slot. Resolve aliases and check the signature before publication. |
| `mapModule(project, owner, specifier, instance, module)` | adds a mapping |

The slots are `launch`, `uncaught`, `host`, `claim` and `executor`.
Resolve `launch` as the pair of ordinary overloads for synchronous
and task entry. Resolve `executor` as the closed class that supplies
the receiver callback. The other slots select the corresponding
external operations. Several slots may name exports of one module.
Only the selected slots contribute to execution.

The first question freezes driver inputs, roots and limits. Apply the
same presence, deadline, identity and module checks to each. Only public
roots count for application and library entries. A late change gives IN10.

"The last" lets a caller write a project from top to bottom. A call without such a row, for example `declareItem` before `describeModule`, is an error of the caller and throws. A function of `index` is one row of data and has an input for each column, at most eight. Every other function of the compiler has at most five.

Bytes are viewed, not copied, until admission decodes them. A caller must not change them before `checkSource` returns.

## 4. Result

Only a successful, fully checked result can yield an executable program view. Diagnostic, issue and limit outcomes expose no executable body. Reject inconsistent internal views before returning a successful result.

`checkProject(project): Outcome` in `project/check` runs the compiler (LLD 02). `checkSource(project: mut<SourceProject>): Check` calls it and makes rows. The rows contain only texts, numbers, truth values, null and lists of rows. A caller reads fields and needs no function for each of them.

    export class Check {
        readonly program: Program | null;
        readonly issue: IssueRow | null;
        readonly diagnostics: List<DiagnosticRow>;
        readonly limit: LimitRow | null;
    }

Exactly one of the four is present, where present means not empty for `diagnostics`. This is the only place that has several fields for one choice: JavaScript cannot see which class of a union it has. `bootstrap/host.d.ts` declares it as a union of four shapes, so TypeScript finds a program only where there is one.

| Row | Fields |
| --- | --- |
| `IssueRow` | code, field, instance or null, module or null, path or null, item: the id for IN10, or null, native: the name in the library of the item with a finding in its text, or null |
| `DiagnosticRow` | code, site, spelling or null, production or null, expected, actual (each text, number or null), expectedSource, actualSource: how the source writes a type or a token there, or null, reason: what to write in this case, or the text of the caller for LINK07 and LINK10, or the message of the error for CONST04, or null, related: `List<SiteRow>`, applications: `List<ApplicationRow>`. The last is for a finding in a text of `code`: the applications that lead to the text, the innermost first. |
| `SiteRow` | instance, module, path, line, column, start, end, text: `TextRow` or null. For a place in a text of `code`, the others are the place of the `code` |
| `TextRow` | text: the whole text of the `code`, start, end: the place in it. `end` is the first position behind it. |
| `ApplicationRow` | name: the function with its closed types, site: `SiteRow` of the call |
| `LimitRow` | kind, dimension, used, requested, ceiling, operation, trail: `List<TrailRow>`. `requested` can be larger than a `uint32`. |
| `TrailRow` | instance, module, start, end, text, each or null. The first one is the place where the limit was reached, the next ones are the requests that led there. `text` is a `TextRow` as in `SiteRow`, for a place in a text of `code`. |

For CONST04, `actual` is the fault name. `reason` is the message, including an empty string. A program can build a very long message. Keep the first 120 Unicode scalars and append `…` only if there are more. Keep control characters as they stand. The primary place and the order of the related places follow [part 7](07-evaluation.md).

Rows are made once, after the check. A check with 10000 diagnostics makes 10000 rows.

`Program` is opaque for JavaScript. It is passed to the functions of a backend. Two functions show what a caller has to choose from:

| Function | Result |
| --- | --- |
| `programModules(program)` | `ModuleRow { instance, module, path }` in program order. Omit the language module at the end. The position is what a backend takes as root. |
| `programEntries(program)` | `EntryRow { root, name }`, with the position of the root. The roots have the order of the modules, whatever the order is in which the caller names them |

The entries of a library are the exported functions of its roots that have a body and no type parameters, each with every declaration of its family. A generic function has no instance of its own, and neither has one with an `ast` parameter. A function whose parameter or result leads to an AST is one of the compiler ([part 22](22-ast.md#7-where-an-ast-can-be)), so it is no entry either. An external operation has no body: it is what the library asks for and not what it offers. A module that exports it gives it to other modules, and a backend finds it in `ProgramRows.externals` where a body uses it.

## 5. Tests

- `test/project/input`: every case of section 2 and of IN01 to IN10, their order, budgets, and byte views. They run on `admit`, without the driver.
- `test/public/rows`: each `Detail`, each issue and each limit becomes a row with the right fields.
- `test/public/declarations`: `host.d.ts` declares the functions of `index.ts` with the same names and inputs, and the rows with the same fields. It refuses a program as a project, a missing argument, an object without a program, and a path into the package.
- `test/public/check`: the four results, through the driver (from part 2).
- `test/public/guide`: every `js` block of `docs/guide/frontend.md` runs, and prints the `text` block that follows it. The example in `docs/examples` prints what its README shows.
- `test/public/isolated`: a project is checked in a context that has only the language and `TextDecoder`. `isolated.mjs` is the client, and it runs in its own process.

Whole programs with their outcome are [cases](12-cases.md).

## With parts 13 and 14

The functions with which a caller answers the collecting stage and describes a library. There is no second way to give a contract: a function of the platform list, one in a native file and one of a library all state facts about an id.

**Identity**

- `instance` is one installed copy of a package or a library. Two copies of the same version in different places are two instances. The caller makes the text and chooses what a copy is, and the compiler only compares it. On .NET it is the whole selection of NuGet, because a program can load only one version of an assembly.
- An **id** is unique in the whole project and names one declaration of one instance. The caller makes it from the instance and the native identity. A second declaration with the same id is IN10.
- Every key of an external declaration in the compiler contains the id. The name of a module is never enough.
- The examples below shorten `node@26.13.1#fs.Stats` to `fs.Stats`.

**Modules**

| Function | Meaning |
| --- | --- |
| `createProject`, `addModule`, `nameModule`, `addRoot`, `addDriver`, `mapModule` | as in section 3. The compiler does not get the name of the target: only the caller writes messages, and it knows the name. |
| `addForm(project, instance, module, bytes)` | the file for all targets, when the file of the target is in force. Only its headers are used (part 13, section 4). It has a key of its own, like every file. `nameModule` gives its paths. Its logical path is that of the file in force, which has to be added before or in the same round. |
| `shareModule(project)` | mark the last source or form as the public common surface of a library for several targets ([part 13](13-modules.md#4-the-file-of-a-module), LINK08). The same open-row rule applies as for `nameModule`. |
| `restrictModule(project, instance, module)` | the module exists for this target only (LINK09) |
| `settingsSpan(start, end)` | Positions of one value in the settings file, in the same units as an automatic import. |
| `useSlash(project, instance, specifier, exported, path, moduleSpan, nameSpan)` | Supply the literal factory of this instance once, before discovery. The two settings spans cover the module specifier and the exported name on the same path. |
| `beginAutoImports(project, instance, path, start, end)` | Open the explicit `autoImport` list for the instance at its settings span. No entries means an empty list. Without a list the compiler supplies `lang:defaults`. |
| `useAmbient(project, instance, specifier, path, start, end)` | Add one module and the source span of its entry to that list. Call `beginAutoImports` once before adding entries for a package. All entries belong to the same settings path. |

Supply the list before discovery of the instance, at most once. Reject an
entry without its list, a repeated module or a late list with IN10.
The private source of the language has no caller-supplied settings.

The slash binding is independent of the automatic imports. Reject a duplicate,
late or malformed row with IN10. For a supplied binding that fails to resolve
or has an invalid factory, report LINK07 at the module or export setting.
For a literal without a binding report LINK07 at its slash. Follow
[part 26](26-public-contracts.md#package-profile-and-slash-literals).

`useSlash` appends one `SlashInput` to `ProjectInput.slashes`. Discovery
follows its module as a dependency of the package without making any
names ambient. After ordinary exports and re-exports, `names/modules/links`
resolves the value to the first declaration of its function family.
`SlashBinding` in `names/bindings/ambient` records the package `owner: string`,
`declaration: DeclarationId`, `moduleSpan: Span` and `nameSpan: Span`.
`Bindings.slash(site: NodeId): SlashBinding | null` uses the package of the
literal. `Bindings.slashCount(): uint32` and
`Bindings.slashAt(position: uint32): SlashBinding` enumerate the settings
of reached packages once each, including packages with no literal.
At header completion require a single function of the prescribed signature.
Report a bad factory at `nameSpan`.

A finding can be at such a place. Its `module` and its `path` are `path`, and its `line` and `column` are null, because the compiler does not have the text of the settings.

**Collecting**

    interface WantedRow {
        readonly instance: string;          // the package that asks
        readonly specifier: string;         // as it is written at the first place
        readonly path: string | null;       // the logical path in the package, or null for a library name
        readonly names: readonly string[];  // sorted by their characters; the exports that are used
        readonly module: string;            // the first place that asks
        readonly start: number;
        readonly end: number;
    }
    interface Wanted {
        readonly state: "open" | "complete" | "stopped";
        readonly rows: readonly WantedRow[];
    }
    nativeEnding(project, extension)   // before the first round, for example ".cs"
    wantedModules(project): Wanted
    spelledMembers(project): readonly string[]
    answerMissing(project, instance, path)
    answerUnknown(project, instance, specifier, reason)
    answerSeveral(project, instance, specifier, reason)

- **Reserved names.** `reservedLibraryReason(name: string): string | null` returns “Names that begin with tsonic belong to no library.” for `tsonic`, `tsonic/…` and `tsonic:…`, and `null` otherwise. Such a library name already has its final answer. It is never in `wantedModules`. A caller that supplies an answer for it, even in the first round, gets IN10 for `answer`.
- **Key.** A path is wanted once for its package and its logical path. So `"./x"` in two folders is two rows, and `"./x"` and `"../a/x.ts"` for the same file are one. A library name is wanted once for its package and its text. An explicitly imported file with the configured native extension has `path: null` and a canonical `specifier` beginning with `./`, relative to the source root. Answer that exact key with `mapModule` or `answerUnknown`. Without a native extension the ordinary Tsonic path rules apply. Reject invalid extensions and late changes as input errors.
- **Answer.** A row is there until it is answered, by `addModule` for a path, by `mapModule` for a library name, by `answerMissing` (LINK01), by `answerUnknown` (LINK07) or by `answerSeveral` (LINK02). An answer is final: after the next question a second one is IN10. Two modules for one address without a question between them are two owners (LINK02). `answerSeveral` says the same without a module, for a caller that knows the owners before it looks for one.
- **State.** `open`: rows are left. `complete`: nothing is left and nothing has failed so far. `stopped`: a source has a finding, an input is wrong or a limit is reached. There are no rows then, and `checkSource` gives the findings. So an empty list alone never means that all is well.
- **Independent of the number of calls.** Each file is parsed once, and its work is counted once. The findings and the limits of a project do not depend on how often the caller has asked.
- Before the first `describeModule`, `checkSource` on an open project reports the open rows as LINK01 or LINK07. If a source has a finding, it reports that and not the open rows. `checkSource` ends the project; it cannot be used again.

**Order.** The caller first answers everything that adds sources: paths, installed Tsonic libraries, forms. A source that is added can want more names of a library, also through a re-export, and can spell more members. When every row that is left belongs to the target, the set is saturated:

1. Modules in the automatic list other than `lang:` modules are among the rows. Resolve `lang:` entries and explicit imports internally. Their `names` are all names of the package that nothing else explains. They are all sent, before one of them is chosen.
2. The caller asks the target once, with all rows and `spelledMembers`.
3. The target describes everything in one batch, with all types that a signature refers to, in whichever module they are.

A description brings no source, so it opens no row. A name of a described module that was wanted and that the batch neither declares nor omits is LINK03 at the import. An id that a declaration refers to and that nothing declares is IN10. The first `describeModule` closes the request: from then on a root, `addModule`, `addForm`, `beginAutoImports`, `useAmbient`, `restrictModule` and `mapModule` to a file are IN10, and so is a path that is still open. At the first `describeModule`, record the current number of mappings. A later mapping may name a described module. A later mapping to a source file gives IN10 `mapping` at its destination, even in the same batch. All source modules precede the described modules in the catalog. Finish discovery before checking for open paths. If a description was supplied, an unresolved path or a late `answerMissing` gives IN10 `path`. For example, resolve `import {x} from "./misc"` before `describeModule`. An earlier explicit missing answer still gives LINK01.

Descriptions can name ids that come later; unknown ids are looked for when the answer is complete.

**Descriptions.** A described module is a module like the others. `mapModule` connects a name with it.

| Function | Meaning |
| --- | --- |
| `describeModule(project, instance, module, native, content)` | begins a module without a file. `native` is its name for messages, `content` the state of the library. |
| `declareItem(project, id, name, native, text)` | one function without a body, constant or alias. `name` is the name that `text` declares, `native` the one in the library. |
| `declareType(project, id, name, native, head)` | a class or an interface. `head` is its text without the braces. It is a function of its own, so that a class without a described member is known as one and nobody has to read the text. |
| `declareMember(project, id, native, text)` | a member of the type that was declared last |
| `referRole(project, name, key)` | in this described module, import the sole active exported source type with that checked runtime role under the local name |
| `referTo(project, name, id)` | in this module, `name` is the type with this id, which can be in another module |
| `passOn(project, name, id)` | this module exports the declaration with this id under `name` |
| `omitItem(project, id, owner, name, count, reason)` | what was left out. `owner` is the id of the class or `null`. `count` is the number of inputs, or `null` for something that is no function or whose number is not known. |
| `omittedInput(project, id, position, type)` | what is known of an input of something omitted: a type in Tsonic. An input without a row of this or the next function is unknown. |
| `omittedKind(project, id, position, name)` | the same for an input that has no type in Tsonic: one kind that it can take. Several rows mean one of them. The kinds are `"text"`, `"number"`, `"truth"`, `"list"`, `"function"`, `"object"` and `"null"`. |
| `nameItems(project, instance, module, text)` | a reader supplies identities for this exact file content. It cannot amend a source `native` contract |
| `nameItem(project, name, id)` | gives an id to a declaration in this file, including a checked body or interface method with a condition. `name` is `f`, `f(int32, string)` or `Class.member`. |

- **`referRole`** names a type role, never an operation. Index source declarations once after admitting the batch facts. Require one supplying declaration in the active source modules. An alias or re-export of the same type supplies no second declaration. A missing or ambiguous supplier is IN10 at the reference. Form the same type-only import as for `referTo`, addressing the declaring module directly. Apply the ordinary export, class and runtime checks. A reader can use `answer.referRole("Address", "pointer.Pointer")` and `Address<uint8>` in the same answer. Collect its source supplier before describing modules, through an ordinary import or a [private provider](21-command.md#6-collecting). Never synthesize a second pointer class.
- **`referTo`** is a type-only import that is bound to the id. All ids of the project are collected first, so two modules can refer to each other, in either order. The name is an ordinary name of the module: it can collide (BIND01), and the declaration behind it has to be exported by its module. Nothing is searched, no ambient name is tried and nothing is loaded at run time. So it cannot reach another copy of the library.
- **Omitted overloads.** A call that no given overload and no omitted one fits is an ordinary error. An omitted overload is ruled out by the number of inputs, or by one input whose known type, with its `values`, cannot take the argument. If it is not ruled out, the call is LINK10 with the reason, also if a given overload fits. An unknown input rules nothing out. The omission stands in the module that declares the given overloads.
- **Kinds** are about arguments that a program can write, with every conversion of the language: a fixed array or a list for a slice is `"list"`, a class or a handle `"object"`. They only rule out, and only if no arm of the argument's type can have one of the kinds. An open type parameter and `Unknown` can have every kind. For example, a supplied `f(x: Unknown)` and an omission for text give LINK10 at `f(v)` when `v` has type `Unknown`. A known boolean rules out that omission. Kinds never choose or rank an overload.
    - A target describes only what is left after it has split a function by the number of inputs and by the forms that it gives. `readFileSync(path, "utf8")` with a text or a `URL` as path is two: the first is given, the second is omitted with `"object"` for the path.
    - Alternatives that belong together are separate omissions, each with an id of its own. An input has a type or kinds: both, or the same kind twice, is IN10.
    - Three cases differ. An input without a row is unknown and rules nothing out. The type `never` rules out every argument, for example for a `ref struct` of .NET. The kind `"null"` is a `null` that is written; an input that is left out is a matter of `count`.
- **`nameItems`.** Compare the supplied text once with the catalog text of every named file (IN10 on a difference), and require each name to match exactly one declaration (IN10 otherwise) only in files already reached for parsing. For example, an unused `misc.ts` with stale text fails without parsing it.

**Facts.** Each function states one fact about a subject of an id. A subject is `"whole"`, `"receiver"`, `"result"`, `"input"` or `"type"`. `position` counts inputs and type parameters, and for `"result"` the inputs of the functions that the operation gives ([part 14](14-descriptions.md), section 9). It is 0 for the first two. A function without a subject below is about the input at `position`.

| Function | Facts of part 14, section 4 |
| --- | --- |
| `stateFact(project, id, subject, position, fact, value)` | those with one closed value: `fails`, `failslater`, `failsclose`, `ends`, `keeps`, `accepts`, `reenters`, `category`, `identity`, `release`, `escapes`, `takes`, and `sendable` and `shareable` with `no`, `yes` or `if` |
| `stateWrites(project, id, subject, position, success, error)` | `writes` |
| `stateCalls(project, id, subject, position, how)` | `calls`, for an input or a place of the result: `"during"`, `"later"`, `"repeated"`, `"foreign"` or `"overlapping"`, one row for each word, or the one row `"never"` for a function that is never called. A place without a row states nothing. A word that is not known, the same word twice, and `"never"` beside another one are IN10. |
| `stateRequires(project, id, subject, position, condition, text)` | `requires`: nothing, a condition that the compiler knows, or a text. The whole operation and each input can have one. |
| `stateThread(project, id, place, position)` | `thread`: `"any"`, `"program"` for the thread on which the program runs, or `"input"` with its position |
| `stateText`, `stateNumber`, `stateTruth` `(project, id, position, value)` | one more value of `values`, also for an omitted function. Pass a number as decimal text to `stateNumber`. Write an optional minus, then zero or a nonzero digit followed by digits, then an optional point followed by one or more digits. An optional exponent starts with `e` or `E`, an optional sign and one or more digits. Reject another digit directly after an initial zero, a leading plus sign, a space or a separator. A floating input admits `0e2` and `-0E+1`, but rejects `00e2`. A point or exponent requires a floating type. Any other spelling gives IN10 for `values` |

For the device facts supplied by `stateFact`, see [part 25](25-kernels.md).
For a [described marker](target-access/27-attributes.md#described-markers)
use `stateFact` with subject `"whole"`, position zero and the fact
`markerSite`, `markerRepeatable` or `markerNamed`. The selected overload
supplies the positional input types. For a checked body or interface method
use `stateRequires(project, id, "whole", 0, "text", condition)`. This id
can state the condition without requiring a native link. The [editor
declarations](21-command.md) supply none of these inputs.

In the compiler each fact that is built is one class of the union `Fact`. A name that is not known, a fact that does not fit its subject, a double row and an impossible combination are IN10, reported by `checkSource`.

- A fact that needs a rule which the check does not have yet leaves the declaration out with "not supported yet". A fact on which no rule depends changes nothing ([part 14, section 4](14-descriptions.md)).
- **A task of a library has no function of its own.** The same holds for every one ([part 9](09-concurrency.md#8-external-operations)).

**Links stay with the caller.** The compiler has no use for them. `Program` names by id: the external operation of each call and each function value, with its closed receiver, type and static arguments; the supplier of each requirement of an interface; the operation that releases a value; each conversion that can fail or copies; and the modules that are loaded because a value is imported from them, also if no call of them is left.

Before it writes anything, the backend compares these ids with its own table: every id has exactly one link of the same instance, and the link supports the closed types. The target also compares the content that it described with the one that it links, both of which it has itself. A link that is missing, double, old or does not fit refuses the program. **Reason:** the compiler could only carry links from one side of the backend to the other.

**Example.** `import { statSync } from "fs"` and `.size` in an application for JavaScript:

    wantedModules  ->  { state: "open", rows: [{ instance: "app", specifier: "fs", path: null, names: ["statSync"], module: "main.ts", … }] }
    spelledMembers ->  ["size"]

    describeModule(p, "node@26.13.1", "fs", "fs", "sha256:…")
    declareItem(p, "fs.statSync(string)", "statSync", "statSync", "export declare function statSync(path: string): Stats;")
    stateRequires(p, "fs.statSync(string)", "whole", 0, "nothing", null)
    stateThread(p, "fs.statSync(string)", "program", 0)
    declareType(p, "fs.Stats", "Stats", "Stats", "export declare class Stats implements Copy")
    stateFact(p, "fs.Stats", "whole", 0, "category", "handle")
    declareMember(p, "fs.Stats.size", "size", "size(): float64;")
    stateRequires(p, "fs.Stats.size", "whole", 0, "nothing", null)
    stateThread(p, "fs.Stats.size", "program", 0)
    omitItem(p, "fs.statSync(string,StatOptions)", null, "statSync", 2, "the options decide between two results")
    omittedInput(p, "fs.statSync(string,StatOptions)", 0, "string")
    mapModule(p, "app", "fs", "node@26.13.1", "fs")

Nothing says whether `statSync` can fail, so it can. A call with a text and a second input is LINK10 with the reason. If `"fs/promises"` is described too and gives the same `Stats`, that module has `referTo(p, "Stats", "fs.Stats")` and no class of its own.

**Tests** on the invented target, beside those of part 14: the same version installed twice, with `referTo`, `passOn` and facts on both; two versions with the same spelling under two local names; two modules that refer to each other; a row for a file whose text has changed; `f(string)` given and `f(int32)` omitted, called with each, and with an omitted `f` whose input is unknown; a re-export in a later source that wants one more name; `"./x"` missing in one of two folders; a source with an error and an exhausted limit while collecting, with one and with five calls of `wantedModules`; a backend table with a missing, a double and an old link.

## Regression checks

- Count language events (nodes, selections, facts, operations and instances) for work limits. Preserve the dimension, location and trail of each limit. Test its exact boundary.
