# Frontend API

The frontend checks a program and gives a backend everything it needs to translate it. It is a function of its input: it reads no files, prints nothing and keeps nothing between two calls. This page describes the functions that JavaScript calls, and how a program in Tsonic reads the result.

[`host.d.ts`](../../bootstrap/host.d.ts) declares every function and type for TypeScript. The [design](../../spec/current/lld/11-interface.md) gives the reasons.

A backend includes the frontend. If you use one, import everything from its package: a program that `@tsonic/host` made does not work with the functions of `@tsonic/javascript`.

## Check a program

```js
import * as api from "@tsonic/host";

const project = api.createProject(true, true);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);
api.addModule(project, "demo", "entry.ts", new TextEncoder().encode("export function main(): void {}"));
api.addRoot(project, "demo", "entry.ts");

const { program } = api.checkSource(project);
console.log(program === null ? "refused" : "accepted");
```

```text
accepted
```

## Describe the project

`createProject(application, prelude)` makes an empty project. An application has one root, and this module exports `main(): void`. A library has one or more roots. With `prelude` the usual names, such as `int32`, need no import.

The other functions add to the project from top to bottom:

| Function | Adds |
| --- | --- |
| `addModule(project, instance, module, bytes)` | A module: its package, its name in the package, and its text in UTF-8. Do not change the bytes before `checkSource` returns. |
| `nameModule(project, logical, diagnostic)` | Other paths for the last module. Imports are resolved from the logical path. Diagnostics show the other one. Without this call both are the name of the module. |
| `addRoot(project, instance, module)` | A root |
| `mapModule(project, owner, specifier, instance, module)` | What an import without a relative path means in the package `owner` |

The package and the name identify a module. Two packages can have modules with the same name.

```js
import * as api from "@tsonic/host";

const project = api.createProject(false, true);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);

const text = new TextEncoder();
api.addModule(project, "shapes", "src/square.ts", text.encode("export function area(side: int32): int32 { return side * side; }"));
api.addModule(project, "app", "main.ts", text.encode('import { area } from "shapes"; export function floor(): int32 { return area(4); }'));
api.nameModule(project, "main.ts", "app/main.ts");
api.mapModule(project, "app", "shapes", "shapes", "src/square.ts");
api.addRoot(project, "app", "main.ts");

const { program } = api.checkSource(project);
for (const { instance, module, path } of api.programModules(program)) console.log(instance, module, path);
console.log(api.programEntries(program).map(entry => entry.name));
```

```text
app main.ts app/main.ts
shapes src/square.ts src/square.ts
[ 'floor' ]
```

### Limits

A project needs all three groups of limits. Each limit is a whole number below 2³². The check stops when it would pass one of them.

| Function | Limits |
| --- | --- |
| `limitSource(project, modules, bytes, nodes, diagnostics)` | Modules, bytes of all texts, nodes of all syntax trees, diagnostics |
| `limitAnalysis(project, depth, work, instances)` | Nesting, steps of the whole check, functions and types that are made from generic ones |
| `limitEvaluation(project, steps, frames, bytes)` | Steps, open calls and memory while the compiler evaluates constants |

The same project with the same limits always stops at the same place. Time does not matter.

### External functions

A module with `declare` functions needs a [contract](../handbook/external.md#the-contract). It belongs to the module that was added last. If it was written for another text, as here, the result is the [issue](#issues) `IN09`.

```js
import * as api from "@tsonic/host";

const project = api.createProject(false, true);
api.limitSource(project, 100, 1000000, 200000, 20);
api.limitAnalysis(project, 256, 10000000, 1000);
api.limitEvaluation(project, 100000, 64, 1000000);

const text = "export declare function fill(target: mut<int32>): void;\n";
const changed = text.replace("int32", "int64");
api.addModule(project, "app", "native.ts", new TextEncoder().encode(changed));
api.addContract(project, "app", "native.ts", "1", text);
api.addOperation(project, 0, false, true, false);
api.addParameter(project, "Contents", "None", false, "Never");
api.addRoot(project, "app", "native.ts");

const { issue } = api.checkSource(project);
console.log(issue.code, issue.field, issue.module);
```

```text
IN09 external native.ts
```

| Function | Meaning |
| --- | --- |
| `addContract(project, instance, module, revision, text)` | The module the contract was written for, a label for its version, and the exact text of this module |
| `addOperation(project, start, mayFail, independent, reentrant)` | One declaration, by the position of `export`. The positions rise. |
| `addParameter(project, normal, failure, retained, callback)` | One parameter, with the words of the handbook |
| `requireCondition(project, condition, obligation)` | The condition of the last parameter: `ExcludeSignedMinimum`, or `Residual` with a text |
| `requireObligation(project, obligation)` | A condition of the last operation that belongs to no parameter |

## Read the result

`checkSource(project)` returns an object with four fields. One of them has the result, and the others are `null` or an empty list.

| Field | Meaning |
| --- | --- |
| `program` | The program is correct |
| `diagnostics` | The program breaks rules of the language. The list has the findings in the order of the source. |
| `issue` | The project is not complete, for example without a root. The program was not looked at. |
| `limit` | A limit was reached. Nothing is known about the program. |

```js
import * as api from "@tsonic/host";

function check(text, nodes) {
    const project = api.createProject(false, true);
    api.limitSource(project, 100, 1000000, nodes, 20);
    api.limitAnalysis(project, 256, 10000000, 1000);
    api.limitEvaluation(project, 100000, 64, 1000000);
    api.addModule(project, "app", "a.ts", new TextEncoder().encode(text));
    api.addRoot(project, "app", "a.ts");
    return api.checkSource(project);
}

function describe({ program, issue, diagnostics, limit }) {
    if (program !== null) return "accepted";
    if (issue !== null) return issue.code + " " + issue.field;
    if (limit !== null) return "limit of " + limit.dimension + ": " + limit.ceiling;
    return diagnostics.map(({ code, site }) => site.path + ":" + (site.line + 1) + ":" + (site.column + 1) + " " + code).join("\n");
}

const text = "export function half(x: int32): int32 {\n    return x > 1;\n}\n";
console.log(describe(check(text, 1000)));
console.log(describe(check(text, 10)));
console.log(describe(api.checkSource(api.createProject(false, true))));
```

```text
a.ts:2:12 BODY02
limit of nodes: 10
IN01 root
```

### Diagnostics

| Field | Meaning |
| --- | --- |
| `code` | One of the [codes](../handbook/errors.md) |
| `site` | The place: `instance`, `module`, `path`, `line`, `column`, `start` and `end` |
| `related` | Other places that explain it, for example the declared type of the result |
| `spelling` | The name in question, or `null` |
| `production` | The part of the grammar in which a syntax error was found, or `null` |
| `expected`, `actual` | What was needed and what was there: a text, a number or `null` |

Lines and columns begin at 0. `start` and `end` are positions in the text in units of UTF-16, as in a JavaScript string: `text.slice(start, end)` is the place. The message for a code is the matter of the caller.

### Limits that were reached

| Field | Meaning |
| --- | --- |
| `kind` | `budget` for a limit of the project, `capacity` for one of the compiler |
| `dimension` | `modules`, `bytes`, `nodes`, `diagnostics`, `depth`, `work`, `instances`, `evaluationSteps`, `evaluationFrames` or `evaluationBytes` |
| `used`, `requested`, `ceiling` | What was used before, what was asked for in addition, and the limit. `requested` is a `bigint`. |
| `operation` | What the compiler was doing |
| `trail` | The place where it stopped, and then the requests that led there. The fields are `null` where no place was known. |

### Issues

`code` is one of `IN01` to `IN10`, `field` names what is wrong, and `instance`, `module` and `path` say for which module, if it is about one. Only the first problem is reported.

An error in the calling program is no issue. `addOperation` without a contract before it, or a missing argument, throws.

## Pass the program on

JavaScript cannot look into a program. Two functions show what there is to choose from:

| Function | Result |
| --- | --- |
| `programModules(program)` | `instance`, `module` and `path` of each module |
| `programEntries(program)` | For a library, the `name` of each function that a root exports, and the position of the `root` in the list of modules. An application has none: it starts with `main`. |

A backend takes the program and the names of the functions that it has to translate. For JavaScript this is `emitJavaScript`.

## Read a program in Tsonic

A backend is written in Tsonic and is compiled together with the frontend. It reads the classes of `src/program` and `src/core` directly. The [design of core and Program](../../spec/current/lld/00-core-and-program.md) describes them.

[inspect.ts](../examples/inspect.ts) is a small reader. It goes through the functions of a program and finds the arguments that a call can change:

| It reads | To find |
| --- | --- |
| `program.rows.instances` | Every function of the program, generic ones once for each choice of types |
| `code.body.rows.operations` | The operations of a function |
| `Call` | Which function is called, and the slots that hold its inputs |
| `Borrow` | The place that was lent, and whether for reading or for change |
| `program.site(origin)` | The place in the source |

[inspect.mjs](../examples/inspect.mjs) compiles the reader and the frontend together and runs them. The [example](../examples/README.md) shows how to start it and what it prints.
