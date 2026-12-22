# Frontend API

[Compiler guide](../README.md) / Embed the compiler

Use [`@tsonic/host`](../../bootstrap/host.d.ts) for direct JavaScript calls.
The [Tsonic API](../../src/index.ts) exposes the complete checked graph to
compiled readers. Both accept an explicit inventory of bytes. Each package
instance owns its handles. When emitting JS, import the checking functions
from `@tsonic/javascript` together with the emitter.

## Supply a project

```js
import * as host from "@tsonic/host";

const key = host.moduleKey("demo", "entry.ts");
const bytes = new TextEncoder().encode("export function main(): void {}");
const file = host.projectSource(key, "entry.ts", "src/entry.ts", bytes, null);
const limits = host.projectLimits(8, 65536, 10000, 20, 256, 1000000, 256, 10000, 64, 1000000);
const input = host.application(key, [file], [], limits, true);
const result = host.checkSource(input);
if (host.outcomeKind(result) === "Accepted") {
    console.log(host.entryName(result, 0), host.entryResult(result, 0));
}
```

This prints `main Void`. The [pixel reader](../examples/inspect.mjs) handles
two files and all four outcomes.

| Input | How to choose it |
| --- | --- |
| `moduleKey(instance, module)` | Stable identity within the graph. Two package instances can contain the same path. |
| `projectSource(key, logical, display, utf8, external)` | Resolution path, diagnostic path, bytes and a [contract](providers.md) or `null`. `source(key, path, bytes, external)` uses one path for both. |
| `application(key, inputs, mappings, limits, prelude)` | One root with an exported concrete `main(): void`. |
| `library([key], inputs, mappings, limits, prelude)` | One or more explicit roots. Select concrete exports when emitting. |
| `mapModule("demo", "geometry", key)` | Add this mapping for a bare specifier imported by package instance `demo`. |
| `prelude` | Pass `true` for the usual built-ins or `false` for explicit imports. |

### Account for work

`projectLimits` takes ten unsigned counts. In order they are modules, total
source bytes, syntax nodes, diagnostics, active depth, cumulative semantic
work, executable instances, evaluation steps, evaluation frames and
evaluation storage bytes. The example uses illustrative limits. See the
[charging rules](../../spec/current/implementation/P01/DIAGNOSTICS.md).

## Handle every outcome

Call `outcomeKind(result)` first. Reading an absent branch throws.

| Result | Direct JavaScript readers |
| --- | --- |
| `Invalid` | `inputIssue`, `inputField`, `inputPath`, `inputPackage` and `inputModule` describe the first malformed input. |
| `Limited` | `limitKind`, `limitDimension`, `limitUsed`, `limitRequested`, `limitCeiling` and `limitOperation` describe the first unpaid request. The requested width is a `bigint`. |
| `Rejected` | Iterate `diagnosticCount(result)`. Use `diagnosticCode(result,i)`, `diagnosticPath`, `diagnosticLine`, `diagnosticColumn`, `diagnosticStart`, `diagnosticEnd` and the spelling, production, expected and actual readers. |
| `Accepted` | `checkedProgram(result)` returns a read-only handle. `moduleCount`, `declarationCount`, `entryCount`, `moduleName`, `entryName` and `entryResult` take the outcome directly. |

For a limit, start at `limitSite(result)` and follow `requestSite(site)` until
`null`. Read `siteModule(site)` and `siteStart(site)` when present. For a source
error use `relatedCount(result,i)` and `relatedPath(result,i,j)` with the
related position readers. Offsets are half-open UTF-16 ranges. Lines and
columns start at zero. Add one for conventional editor positions.

### Diagnose a refusal

| Example | Where to look |
| --- | --- |
| A named input appears twice or a mapping points at the wrong module | Start with `inputIssues()` and compare package identities, paths and the requested root. |
| `SYN03` or `SYN06` | Use the token span and production to distinguish an expected token from syntax outside the implementation. |
| `SYN11` | The range covers the backslash and [unknown character](language.md#writing-backslashes). Use the character directly or write `\\` for the backslash. |
| `SYN12` | The range covers the first token of a [split return value](language.md#returning-a-value-across-lines). Start the value on the return line, or end a bare return with `return;`. |
| `BIND01` | Inspect the later duplicate binding and its related site at the first definition. |
| `ENTRY01` | Confirm the application root exports `main`. A library root has a different entry contract. |
| `CONST01` or `CONST02` | Trace the closing dependency. A cycle in type inference differs from a cycle while requesting a value. |
| `CONST03` or `CONST04` | Follow the required computation to an ineligible operation or result, or to the specific evaluation fault. |
| `UNSAFE03` | Check for a statically excluded argument, such as the minimum signed integer passed to the [external magnitude example](providers.md). |

The [published vocabulary](../../test/reader/vocabulary.d.ts) lists the input, source and reference codes. The [constant rules](../../spec/current/implementation/P02/MODULES.md) describe how a request reaches the offending operation.

## Traverse the checked graph

The methods in this section belong to the **Tsonic reader**. Link a
typed consumer with `compile` from `@tsonic/host/build` as shown in
[inspect.mjs](../examples/inspect.mjs). Its [source](../examples/inspect.ts)
imports only public program types. The emitted entry points return records
and scalars to JavaScript.

A **reference** identifies an object in one accepted program. A **range**
provides `count()` and zero-based `at(i)`. A **read** exposes `ok()` followed by
`value()` on success or `issue()` on failure. Obtain fresh references after
each check.

```ts
import type { CheckedProgram, EntryRef } from "@tsonic/host";
import type { uint32 } from "tsonic/core";

export function cleanupCount(program: CheckedProgram, ref: EntryRef): uint32 {
    const read = program.entry(ref);
    const entry = read.value();
    return program.exits(entry.scope(), entry.context()).value().cleanupCount();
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

```ts
import type { CheckedProgram, ContextRef, NodeRef } from "@tsonic/host";

export function useKind(program: CheckedProgram, node: NodeRef, context: ContextRef): string | null {
    const use = program.use(node, context);
    return use.ok() ? use.value().kind() : null;
}
```

Dispatch on `kind()` before requesting a kind-specific field. The following groups are a lookup aid. The [use reader](../../src/checked/use.ts) and [vocabulary](../../test/reader/vocabulary.d.ts) give the complete names.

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
