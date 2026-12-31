# Frontend API

The frontend checks a program and gives a backend everything it needs to translate it. It is a function of its input: it reads no files, prints nothing and keeps nothing between two calls. This page describes the functions that JavaScript calls, and how a program in Tsonic reads the result.

[`host.d.ts`](../../compilers/shared/bootstrap/host.d.ts) declares every function and type for TypeScript. The design gives the reasons.

A backend includes the frontend. If you use one, import everything from its package: a program that `@tsonic/host` made does not work with the functions of `@tsonic/javascript`.

## Check a program

```js
import * as api from "@tsonic/host";

const project = api.createProject(true);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);
api.addModule(project, "demo", "entry.ts", new TextEncoder().encode("export function main(): void {}"));
api.addRoot(project, "demo", "entry.ts");

const { assembly } = api.checkSource(project);
console.log(assembly === null ? "refused" : "accepted");
```

```text
accepted
```

## Describe the project

`createProject(application)` makes an empty project. An application has one root, and this module exports `main(): void`. A library has one or more roots. The names of the language, such as `int32`, need no import.

The other functions add to the project from top to bottom:

| Function | Adds |
| --- | --- |
| `addModule(project, instance, module, bytes)` | A module: its package, its name in the package, and its text in UTF-8. Do not change the bytes before `checkSource` returns. |
| `nameModule(project, logical, physical, diagnostic)` | Paths for the last module. The logical path identifies the module across targets. Relative imports start from the physical path. Diagnostics show the diagnostic path. All three default to the module name. |
| `addRoot(project, instance, module)` | A public root |
| `includeModule(project, instance, module)` | Include an existing source and follow its dependencies without exposing an entry. Register it before the first source question. Repeated inclusion of the same module has no further effect. |
| `reservedLibraryReason(name)` | Why `tsonic`, `tsonic/…` and `tsonic:…` cannot name a library, or `null` for other names. The compiler reports LINK07 for these imports without asking for them. A mapping for a reserved name is IN10. |
| `mapModule(project, owner, specifier, instance, module)` | What an import without a relative path means in the package `owner` |

The package and the name identify a module. Two packages can have modules with the same name.

```js
import * as api from "@tsonic/host";

const project = api.createProject(false);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);

const text = new TextEncoder();
api.addModule(project, "shapes", "src/square.ts", text.encode("export function area(side: int32): int32 { return side * side; }"));
api.addModule(project, "app", "main.ts", text.encode('import { area } from "shapes"; export function floor(): int32 { return area(4); }'));
api.nameModule(project, "main.ts", "main.ts", "app/main.ts");
api.mapModule(project, "app", "shapes", "shapes", "src/square.ts");
api.addRoot(project, "app", "main.ts");

const { assembly } = api.checkSource(project);
const { program } = assembly;
for (const { instance, module, path } of api.programModules(program)) console.log(instance, module, path);
console.log(api.programEntries(program).map(entry => entry.name));
```

```text
app main.ts app/main.ts
shapes src/square.ts src/square.ts
[ 'floor' ]
```

### Files for one target

If a module has a file for this target beside the file for all targets, the first one is added with `addModule` and the other one with `addForm`. Both get the same logical path with `nameModule`. The compiler compares what they offer and does not read the bodies of the second one. Give `useTarget` the file key and each target on which the file is used. Give `offerTarget` the importing instance, logical path or library name, the library flag and each target on which the address resolves. Use the same sets for automatic imports and re-exports. Supply each target once. If the selected target is absent but another target supplies the module, pass the offered targets and `answerUnavailable` with the explanation. A host without target annotations makes no target distinction.

For a displaced form, request only the dependencies of the public contract
and exported constant values. A private helper type used by an exported
signature still needs an answer. An import used only for a private field
of that implementation does not. Check the private field and its import
on each target that selects the implementation.

Call `shareModule(project)` immediately after adding a source or form
that supplies a public contract across targets. Register the extension
of a native source with `nativeEnding(project, extension)`. A command
can ask `activeModules(project, linux)` for the requests that remain
on the selected platform.

A native reader may need a type from a Tsonic library the application
does not import. Add its source and call `includeModule` using the
installation and logical module chosen for the reader. Resolve all
source questions before describing the native module. Use `referSource`
in the description to bind the type to the selected export. The
inclusion itself selects no export or runtime operation.

Use `addDriver(project, slot, instance, module, exported)` to provide
a driver root. It has no effect on the list of user exports.

### Ambient modules

Start an explicit list with `beginAutoImports(project, instance, path, start, end)`.
An empty list suppresses the default imports. Each `useAmbient` adds one
module to this list.

Use `useSlash(project, instance, specifier, exported, path, moduleSpan, nameSpan)`
to select the factory for slash literals in a package. Build the spans of
the module and export names with `settingsSpan(start, end)` using offsets
in the settings file.

`useAmbient(project, instance, specifier, path, start, end)` lets every file of the package use the exports of a library without an import. `path`, `start` and `end` say where the entry stands in the settings of the package. The library is wanted like one that is imported.

### Limits

A project needs all three groups of limits. Each limit is a whole number below 2³². The check stops when it would pass one of them.

| Function | Limits |
| --- | --- |
| `limitSource(project, modules, bytes, nodes, diagnostics)` | Modules, bytes of all texts, nodes of all syntax trees, diagnostics |
| `limitAnalysis(project, depth, work, instances)` | Nesting, steps of the whole check, functions and types that are made from generic ones |
| `limitEvaluation(project, steps, frames, bytes)` | Steps, open calls and memory while the compiler evaluates constants |

The same project with the same limits always stops at the same place. Time does not matter.

### External functions

A source declaration carries its contract. Put facts about the operation in the first argument to `attr`. Name each input that needs its own facts in the second argument. Here `fill` can change the contents of `target` on success and keeps no loan to it.

```js
import * as api from "@tsonic/host";

const text = `import { attr, native } from "lang:attributes";
attr(native({ thread: "any", requires: "nothing", fails: false }),
    { target: native({ writes: ["contents", "none"], escapes: "no" }) });
export declare function fill(target: mut<int32>): void;`;

const project = api.createProject(false);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);
api.addModule(project, "app", "native.ts", new TextEncoder().encode(text));
api.addRoot(project, "app", "native.ts");
console.log(api.checkSource(project).assembly !== null);
```

```text
true
```

When a target reader describes a library without Tsonic source, it supplies facts by declaration id.

| Function | States |
| --- | --- |
| `stateRequires(project, id, subject, position, condition, text)` | What the caller has to make sure of: `"nothing"`, `"minimum"` to exclude the smallest number, `"required"` with null for an unchecked reader obligation, or `"text"` with nonblank text. It has to be stated for the whole. |
| `stateThread(project, id, place, position)` | Where it can be called: `"any"`, or `"program"` for the thread of the program. It has to be stated. |
| `stateFact(project, id, subject, position, fact, value)` | For the whole: `fails`, `ends`, `reenters`. For an input: `keeps`, `escapes`, `accepts`. For the receiver: `escapes`. For a class: `category`, `release` (of an owner), `identity`, `sendable`, `shareable`. For a type parameter: `takes`. |
| `stateWrites(project, id, subject, position, success, error)` | What happens to a `mut` input after success and after an error: `"none"`, `"contents"` or `"replace"` |
| `stateCalls(project, id, subject, position, how)` | When a function that is passed can be called: `"during"`, `"later"`, `"repeated"`, `"foreign"` or `"overlapping"`, one row for each, or one row `"never"`. The subject is `"input"`, or `"result"` for an input of a function that the operation gives. These are counted from 0 in the order of the declaration. |
| `stateText`, `stateNumber`, `stateTruth` `(project, id, position, value)` | One value that the input can have. For `stateNumber`, pass decimal text such as `"-9223372036854775808"` or `"0.125"`. Write a JSON number without spaces. A point or exponent such as `"1.5e+2"` needs a floating type. Without such a row the input can have every value. |

`subject` is `"whole"`, `"receiver"`, `"input"` or `"type"`, and `position` is the number of the input or of the type parameter, or 0. What a class contains stands in its text as private fields. What is not stated has the most careful value, for example `fails` is `yes`. Where this is not possible, the declaration is refused with `EXTERNAL02`.

### Answer requests for modules

Call `wantedModules(project)` after adding the roots and after each batch of answers. While the state is `open`, the rows identify the missing paths and library names. Supply files with `addModule` and resolve library names with `mapModule`. If the state is `stopped`, call `checkSource` for the failure. Only `complete` means every request has an answer and no failure has been reported so far.

| Function | Answer |
| --- | --- |
| `answerMissing(project, instance, path)` | The file is missing (`LINK01`). |
| `answerUnknown(project, instance, specifier, reason)` | No library supplies the name (`LINK07`). |
| `answerSeveral(project, instance, specifier, reason)` | More than one library supplies the name (`LINK02`). |

Resolve all files before describing libraries. A new file can introduce more imports or use more members. Send the remaining requests and `spelledMembers(project)`, the sorted names used after a dot or declared as members of a source `declare class` (including members with no callers), to the target together. Give the resulting descriptions in one batch.

### Libraries without a source

A target describes a library with the text of its declarations and with statements. The program below calls a function of a module that has no file.

```js
import * as api from "@tsonic/host";

const project = api.createProject(false);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);
const text = 'import { size } from "files";\nexport function f(): int32 { return size("a", true); }\n';
api.addModule(project, "app", "a.ts", new TextEncoder().encode(text));
api.addRoot(project, "app", "a.ts");
console.log(api.wantedModules(project).rows.map(({ specifier, names }) => specifier + ": " + names));

api.mapModule(project, "app", "files", "files@1", "main");
api.describeModule(project, "files@1", "main", "Files", "version 1");
api.declareItem(project, "files.size", "size", "Size", "export declare function size(path: string): int32;");
api.stateRequires(project, "files.size", "whole", 0, "nothing", null);
api.stateThread(project, "files.size", "any", 0);
api.omitItem(project, "files.size.2", null, "size", 2, "it needs a class that has no form here");

const [{ code, reason }] = api.checkSource(project).diagnostics;
console.log(code + ": " + reason);
```

```text
[ 'files: size' ]
LINK10: it needs a class that has no form here
```

| Function | Meaning |
| --- | --- |
| `describeModule(project, instance, module, native, content)` | Begins a module. `native` is its name for messages, `content` the state of the library that was read. |
| `nativeSlots(project, slots)` | Supply the target's location key convention before collecting modules. For JavaScript use `api.javaScriptSlots()`. Shared adds the caller's executor when required. |
| `declareBinding(project, id, owner, name, form, arity)` | Record a native implementation for an authored binding. Count the actual formal parameters, excluding an implicit receiver. |
| `declareItem(project, id, name, native, text)` | One function, constant or alias, with its text |
| `declareType(project, id, name, native, head)` | A class or an interface. `head` is its text without the braces. |
| `declareMember(project, id, native, text)` | A member of the type that was declared last |
| `referSource(project, name, instance, module, exported)` | Import a type from a project source module under the local name `name`. The reader takes `instance` from the installed package row. |
| `referTo(project, name, id)`, `passOn(project, name, id)` | In this module `name` is the type with this id; this module exports the declaration with this id |
| `omitItem(project, id, owner, name, count, reason)` | Something that was left out, with the number of its inputs or `null`. `owner` is the id of the class of a member, or `null`. |
| `omittedInput(project, id, position, type)`, `omittedKind(project, id, position, name)` | What is known of an input of it: a type, or one of the kinds `text`, `number`, `truth`, `list`, `function`, `object` and `null` |

A class of a library has a category. The two that a program can use now:

| `category` | Meaning | In its head |
| --- | --- | --- |
| `handle` | A name for an object of the platform. A copy names the same object. It has no fields. `===` needs the statement `identity`. | `implements Copy` |
| `value` | Plain data that is copied field by field | `implements Copy` |

```js
import * as api from "@tsonic/host";

const project = api.createProject(false);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);
const text = 'import { File } from "files";\nexport function f(): int32 { return new File("a").size(); }\n';
api.addModule(project, "app", "a.ts", new TextEncoder().encode(text));
api.addRoot(project, "app", "a.ts");
api.mapModule(project, "app", "files", "files@1", "main");
api.describeModule(project, "files@1", "main", "Files", "version 1");
api.declareType(project, "File", "File", "File", "export declare class File implements Copy");
api.declareMember(project, "File.new", "File", "constructor(path: string);");
api.declareMember(project, "File.size", "size", "size(): int32;");
api.stateFact(project, "File", "whole", 0, "category", "handle");
for (const id of ["File.new", "File.size"]) {
    api.stateRequires(project, id, "whole", 0, "nothing", null);
    api.stateThread(project, id, "any", 0);
}

console.log(api.checkSource(project).assembly !== null);
```

```text
true
```

A call that could mean something left out is refused with `LINK10`, also if a function that is there fits. After the first description nothing else can be added to the project.

## Read the result

`checkSource(project)` returns an object with four fields. One of them has the result, and the others are `null` or an empty list.

| Field | Meaning |
| --- | --- |
| `assembly` | The check succeeded. Read the checked program from `assembly.program`. |
| `diagnostics` | The program breaks rules of the language. The list has the findings in the order of the source. |
| `issue` | The project is not complete, for example without a root. The program was not looked at. |
| `limit` | A limit was reached. Nothing is known about the program. |

```js
import * as api from "@tsonic/host";

function check(text, nodes) {
    const project = api.createProject(false);
    api.limitSource(project, 100, 1000000, nodes, 20);
    api.limitAnalysis(project, 256, 10000000, 1000);
    api.limitEvaluation(project, 100000, 64, 1000000);
    api.addModule(project, "app", "a.ts", new TextEncoder().encode(text));
    api.addRoot(project, "app", "a.ts");
    return api.checkSource(project);
}

function describe({ assembly, issue, diagnostics, limit }) {
    if (assembly !== null) return "accepted";
    if (issue !== null) return issue.code + " " + issue.field;
    if (limit !== null) return "limit of " + limit.dimension + ": " + limit.ceiling;
    return diagnostics.map(({ code, site }) => site.path + ":" + (site.line + 1) + ":" + (site.column + 1) + " " + code).join("\n");
}

const text = "export function half(x: int32): int32 {\n    return x > 1;\n}\n";
console.log(describe(check(text, 1000)));
console.log(describe(check(text, 10)));
console.log(describe(api.checkSource(api.createProject(false))));
```

```text
a.ts:2:12 BODY02
limit of nodes: 10
IN01 root
```

### Diagnostics

| Field | Meaning |
| --- | --- |
| `code` | One of the [codes](../handbook/reference/errors.md) |
| `site` | The place: `instance`, `module`, `path`, `line`, `column`, `start` and `end`. `line` and `column` are `null` for a place in the settings of a package. |
| `related` | Other places that explain it, for example the declared type of the result |
| `spelling` | The name in question, or `null` |
| `production` | The part of the grammar in which a syntax error was found, or `null` |
| `expected`, `actual` | What was needed and what was there: a text, a number or `null` |
| `reason` | Why a library or a part of it cannot be used, as the caller wrote it, or `null` |

Lines and columns begin at 0. `start` and `end` are positions in the text in units of UTF-16, as in a JavaScript string: `text.slice(start, end)` is the place. The message for a code is the matter of the caller.

### Limits that were reached

| Field | Meaning |
| --- | --- |
| `kind` | `budget` for a limit of the project, `capacity` for one of the compiler |
| `dimension` | `modules`, `bytes`, `nodes`, `diagnostics`, `depth`, `work`, `instances`, `evaluationSteps`, `evaluationFrames` or `evaluationBytes` |
| `used`, `requested`, `ceiling` | What was used before, what was asked for in addition, and the limit. `requested` is a `bigint`. |
| `operation` | What the compiler was doing |
| `trail` | The place where it stopped, and then the requests that led there. The fields are `null` where no place was known. `text` is the place in the text of a `code`, or `null`. |

### Issues

`code` is one of the codes `IN…`, `field` names what is wrong, and `instance`, `module` and `path` say for which module, if it is about one. `item` is the id if a description is wrong. Only the first problem is reported.

An error in the calling program is no issue. `declareItem` without `describeModule` before it, or a missing argument, throws.

## Pass the program on

JavaScript cannot look into a program. Two functions show what there is to choose from:

| Function | Result |
| --- | --- |
| `programModules(program)` | `instance`, `module` and `path` of each module |
| `programEntries(program)` | For a library, the `name` of each function that a root exports, and the position of the `root` in the list of modules. An application has none: it starts with `main`. |

Keep the assembly for selection. Pass its `program` field to `programModules` and `programEntries` to inspect the available roots.

## Read a program in Tsonic

A backend is written in Tsonic and is compiled together with the frontend. [The checked program](../../compilers/shared/design/HLD.md#5-core-program) defines the checked program. [The target interface](../../compilers/shared/design/hld/writers.md) defines what a backend may read. The backend requests a selection for its entries and uses the shared answers for reachable code, loans and cleanup.

The [inspection example](../examples/inspect.ts) lists direct calls that receive a mutable loan in a slot. It scans the stored operations of all function instances, including operations that execution may never reach.

| It reads | To find |
| --- | --- |
| `program.instances()` and `program.instance(id)` | Each function instance, including the instances of a generic function |
| `code.body.rows.operations` | The operations of a function |
| `Call` | Which function is called, and the slots that hold its inputs |
| `Borrow` | The place that was lent, and whether for reading or for change |
| `program.site(origin)` | The place in the source |

[inspect.mjs](../examples/inspect.mjs) compiles the reader and the frontend together and runs them. The [example](../examples/README.md) shows how to start it and what it prints.
