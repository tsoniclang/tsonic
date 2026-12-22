# Frontend API

[Compiler guide](../README.md) / Embed the compiler

The public entry point is [`@tsonic/host`](../../src/index.ts). A host supplies bytes and an explicit inventory. `checkSource` returns one outcome. Only acceptance provides a read-only `CheckedProgram`. A target can inspect that program without parsing the text again.

## Supply a project

```js
import {
    Accepted, EvaluationLimits, ModuleKey, ProjectLimits, ProjectRoot,
    SourceInput, SourceProject, checkSource
} from "@tsonic/host";

const key = new ModuleKey("demo", "entry.ts");
const source = new TextEncoder().encode("export function main(): void {}");
const file = new SourceInput(key, "entry.ts", "src/entry.ts", source);
const limits = new ProjectLimits(
    8, 65536, 10000, 20, 256, 1000000, 256,
    new EvaluationLimits(10000, 64, 1000000)
);
const project = new SourceProject(ProjectRoot.application(key), [file], [], limits);
const outcome = checkSource(project);
if (outcome.kind() === Accepted) {
    const program = outcome.program();
    const main = program.entry(program.root().entry()).value();
    console.log(main.name(), program.type(main.resultType()).value().kind());
}
```

**Expected** output is `main Void`. For a two-file project with all refusal branches, read [inspect.mjs](../examples/inspect.mjs).

| Input | How to choose it |
| --- | --- |
| `ModuleKey(packageInstance, module)` | Stable identity within the supplied graph. Two package instances can contain the same path. |
| `SourceInput(key, logicalPath, diagnosticPath, utf8, external?)` | Resolution path, display path and raw bytes. An optional [external contract](providers.md) binds declaration text and effects. |
| `ProjectRoot.application(key)` | One selected module with an exported concrete `main(): void`. |
| `ProjectRoot.library([firstKey, secondKey])` | Explicit library roots. Select callable exports later at emission. |
| `ModuleMapping("demo", "geometry", targetKey)` | Map the bare specifier `geometry` in the importing package instance `demo`. Put mappings in the third `SourceProject` argument. |
| `SourceProject(root, inputs, mappings, limits, prelude?)` | Use `false` for explicit core imports. Omission enables the normal prelude. |

### Account for work

`ProjectLimits` takes, in order, module count, total source bytes, syntax nodes, diagnostics, active depth, cumulative semantic work, distinct executable instances and an `EvaluationLimits` object. The latter sets executed steps, simultaneous frames and cumulative storage bytes. The snippet uses example budgets. Adjust them for your project. See [exact charging rules](../../spec/current/implementation/P01/DIAGNOSTICS.md).

## Handle every outcome

| `kind()` | Valid accessor | Response |
| --- | --- | --- |
| `Invalid` | `inputIssues()` | Inspect `code()`, `field()`, `key()` and `diagnosticPath()`. Repair the inventory or project input. |
| `Limited` | `limit()` | Inspect budget or capacity, the dimension, requested amount and originating operation. |
| `Rejected` | `diagnostics()` | Report source errors with primary and related locations. |
| `Accepted` | `program()` | Read the checked graph or supply it to a target. |

For a limit, compare `used()`, `requested()` and `ceiling()`. Start at `site()` and follow `request()` until null. Each site names the operation and can provide a module key and span. This helps locate an expensive request inside a specialization or required calculation.

A source diagnostic exposes `code()`, `key()`, `diagnosticPath()`, `span()`, `line()`, `column()` and `related()`. Include `production()`, `spelling()`, `expected()` and `actual()` when present. Spans use half-open UTF-16 offsets into decoded text. Lines and columns start at zero. Add one when displaying conventional editor positions. Source byte budgets count UTF-8 bytes.

### Diagnose a refusal

| Example | Where to look |
| --- | --- |
| A named input appears twice or a mapping points at the wrong module | Start with `inputIssues()` and compare package identities, paths and the requested root. |
| `SYN03` or `SYN06` | Use the token span and production to distinguish an expected token from syntax outside the implementation. |
| `BIND01` | Inspect the later duplicate binding and its related site at the first definition. |
| `ENTRY01` | Confirm the application root exports `main`. A library root has a different entry contract. |
| `CONST01` or `CONST02` | Trace the closing dependency. A cycle in type inference differs from a cycle while requesting a value. |
| `CONST03` or `CONST04` | Follow the required computation to an ineligible operation or result, or to the specific evaluation fault. |
| `UNSAFE03` | Check for a statically excluded argument, such as the minimum signed integer passed to the [external magnitude example](providers.md). |

The [published vocabulary](../../src/platform/vocabulary.ts) lists the input, source and reference codes. The [constant rules](../../spec/current/implementation/P02/MODULES.md) describe how a request reaches the offending operation.

## Traverse the checked graph

A **reference** identifies an object in this accepted program. A **range** provides `count()` and zero-based `at(i)`. A **read** exposes `ok()` followed by `value()` on success or `issue()` on failure. References belong to one program. Obtain fresh ones after each check.

```js
function read(result) {
    if (!result.ok()) throw new Error(result.issue().code());
    return result.value();
}

function describeEntry(program, ref) {
    const entry = read(program.entry(ref));
    const declaration = read(program.declaration(entry.declaration()));
    const source = read(program.source(declaration.module()));
    const body = read(source.node(entry.body()));
    const exits = read(program.exits(entry.scope(), entry.context()));
    return {
        name: entry.name(),
        file: source.diagnosticPath(),
        offset: body.span().start(),
        result: read(program.type(entry.resultType())).kind(),
        exits: exits.count(),
        cleanups: exits.cleanupCount()
    };
}
```

Pass `program.root().entry()` for an application. For a library enumerate `program.root().libraryCount()` and `libraryModule(i)`, then select an entry by a concrete reference or exported name. The complete `program.entries()` range includes internal executable bodies.

| Starting point | What it tells you |
| --- | --- |
| `modules()` → `source(ref)` | Key, logical and diagnostic paths, text, line/column lookup, root and nodes. Each node provides kind, span and ordered children. |
| `link(node)` and `core(ref)` | Immediate source, type and value declarations or standard-module bindings. Re-exports preserve the original declaration. |
| `declarations()` → `declaration(ref)` | Definition, containing declaration, name, type parameters, result, field access, visibility, decorator and external contract as applicable. |
| `type(ref)` | Numeric domain, nominal and interface identity, field layout, union alternatives, type arguments, static bits, callable signature, origins and capabilities. |
| `entries()` → `entry(ref)` | Concrete function, containing type, ordered type arguments, body, result, scope and context. |
| `contexts(node)` → `use(node, context)` | The selected operation in the definition or a particular concrete specialization. |
| `exits(scope, context)` | Control transfers and cleanup inventory for that scope in that context. |

### Read the operation in its context

The same generic source node can have different concrete types. When lowering an entry, use its `context()`. For exploration, enumerate the contexts of a known operation node. A syntax node can have no checked use.

```js
function usesOf(program, node) {
    const contexts = read(program.contexts(node));
    const kinds = [];
    for (let i = 0; i < contexts.count(); i++) {
        const use = program.use(node, contexts.at(i));
        if (use.ok()) kinds.push(use.value().kind());
    }
    return kinds;
}
```

Dispatch on `kind()` before requesting a kind-specific field. The following groups are a lookup aid. The [use reader](../../src/checked/use.ts) and [vocabulary](../../src/platform/vocabulary.ts) give the complete names.

| Question | Relevant observations |
| --- | --- |
| What value and storage are involved? | `type`, `storageType`, `local`, `localAccess`, `fieldAccess`, `copiesResult`, `indexMode` and `constantIndex`. An index can be constant, bounded or dynamic. |
| What arithmetic was selected? | `operator`, `operandDomain`, `arithmeticPolicy`, `conversionRule` and the high/low literal words. |
| What can the branch see? | `patternType`, `matchedType`, `remainingType`, `presentType` and `branchOutcome`. Loop roles and `jumpTarget` identify the selected control edges. |
| What receives a call? | `endpoint` distinguishes source, template, requirement, interface, external and callable-value calls. Read the relevant declaration, entry, receiver, arguments, grant modes and type arguments. |
| How does interface delivery work? | `interfaceDelivery()` identifies source type, interface, claim head and access. For a closed delivery enumerate `slotCount()` and pair `requirementAt(i)` with `implementationAt(i)`. `program.implementation(head, requirement)` reads a declared implementation. |
| What can a returned value borrow? | On the callable type read `resultAccess()`, then each origin's access, shape, parameter, input depth and field path. A call's `originArgument` maps back to its input. |
| What stays live? | Captures record root, site, storage, grant and writes. Suspensions expose `reachesSuspension`, `liveCount`, `liveSource` and `liveRole`. |
| What cleanup or external effect applies? | Release kind, role, storage and region, resource operation, acknowledgement, handler reachability and pending-exit facts. |

A `CheckedConstant` carries a type and kind. Numeric values expose `high()` and `low()` words. Text, booleans and finite indices use `text()`, `boolean()` and `index()`. Fixed arrays and nominal products expose ordered children through `count()` and `at(i)`. Absence needs no payload.

### Exits and invalid reads

An `ExitRange` distinguishes normal completion, return, throw, break, continue, close and no-return paths. Each exit identifies its source, block, scope and context. Read `cleanupCount()`, `cleanupSource(i)` and `cleanupKind(i)` on the range for automatic release, guard release and mandatory completion.

| Reference issue | Check |
| --- | --- |
| `REF01` | Was the reference issued for the requested domain? |
| `REF02` | Did it come from this accepted program? |
| `REF03` | Does the owning table admit its position? |
| `REF04` | Do the valid references belong together, for example this scope and this context? |

[Publication contract](../../spec/current/implementation/P01/PUBLICATION.md) · [Next · Node ESM →](javascript.md)
