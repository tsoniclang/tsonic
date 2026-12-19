# Tsonic language contract

**Source contract · not yet implemented.** Every Tsonic program must parse unchanged using the pinned TypeScript grammar. No new punctuation, contextual parser mode or rewriting before parsing. A Tsonic program is checked as Tsonic from the beginning; it need not first pass the TypeScript checker. This page fixes the common boundary. The six chapters below own the detailed rules and examples. [Architecture](HLD.md) and [implementation decisions](LLD.md) describe how to realize them, not competing definitions of the language.

| Chapter | Source question | Required distinction |
| --- | --- | --- |
| [G0 · Foundations](language/G0-language-foundations.md) | What must survive compilation? | Written syntax, identity, selected behavior, effects, contracts and failure order |
| [G1 · Native types and values](language/G1-native-types-and-values.md) | What is this value and operation? | Domain and precision, copy vs identity, defaults, one absence state, selected overload |
| [G2 · Compile-time programming](language/G2-compile-time-programming.md) | What must be known now? | Specialization vs execution, static branches, finite iteration and non-executing quotation |
| [G3 · Dependent types and shapes](language/G3-dependent-types-and-shapes.md) | What does this particular value change about the type? | Exact and symbolic dimensions, computed results, bounded indices and live indexing |
| [G4 · Ownership and references](language/G4-ownership-and-references.md) | Who can do what, to which storage, until when? | Transfer, shared/exclusive access, release, caller slots, unsafe obligations and external contracts |
| [G5 · Higher-kinded types](language/G5-higher-kinded-types.md) | Can an argument be a generic declaration itself? | Named constructors of fixed positive arity, application, forwarding and explicit operations |

**Reading the examples.** A block illustrates a rule, not necessarily a complete module. Omitted imports and external declarations are supplied by the example's environment. Professional tests must use real declarations and isolate intentional errors. A comment showing a live result specifies behavior to preserve, not an instruction to execute arbitrary source inside the checker.

## Source envelope

Use the pinned TSTS grammar, lexical rules, binding, name resolution and ordinary type rules for constructs with no Tsonic distinction. Reuse is subject to the guarantees below, including inside otherwise ordinary code. A TypeScript acceptance is not evidence for a callable promise, stable read, lifetime, initialized slot or exact numeric domain. Keep authored identifiers, text, ranges, comments, token spelling, evaluation order and actual AST child roles. A grammar upgrade does not automatically admit new operations. Use strict checking. Source validity is independent of installed packages on the compiler machine and of target options.

| Construct | What carries through | What does not follow |
| --- | --- | --- |
| Modules and declarations | Imports, re-exports, type-only vs live edges, aliases, module cycles, visibility, overloads, merging of legitimate declarations | Reopening a declaration cannot add a runtime member, change an intrinsic or manufacture an implementation. |
| Type expressions | Ordinary inference, unions, intersections, tuples, literal and template types, indexed access, mapped and conditional types, structural constraints and utility types | No erasing domains, ownership or writable storage restrictions; no runtime reflection. |
| Functions and classes | Lexical scope, captures, defaults, optional and rest arguments, methods, accessors, parameter properties, overrides, construction and dispatch | No replacing methods or prototype mutation. A callable field is not a method. |
| Expressions | Context, receiver, argument correspondence, object construction, spreads, destructuring, assertions, short-circuiting, optional access and mutation | No reordered operands, invented receiver, repeated getter, assertion-generated check, cast-based permission or temporary write-back. |
| Flow | Narrowing at the use, branches and loops, exceptions, cleanup, async and generator suspension, delegated iteration and resumption | No scheduler, state machine or assumed retention policy. A suspension cannot revive invalid access. |
| TS-specific notation | Preserve syntax and declared references, including ambient inputs, JSX, decorators, tagged templates, enum members and private names, where the input language defines their operation | Do not silently assume React, decorator metadata, a JavaScript global environment or JS module initialization. A feature needing a missing source contract has no executable approval merely because it parses. |

Separate **type-level** metaprogramming from live operations. For example, a mapped type can describe keys; it cannot prove the storage order of fields. A conditional type can classify a type; it cannot infer an actual callback implementation. Source-only syntax must remain inspectable even where no operation survives.

Reject runtime shape mutation, dynamic interception, unchecked escape through `any` and an operation that depends on an unverified assertion. `unknown` requires valid narrowing before use. An assertion may describe an already justified view; it cannot establish storage, freshness, a range, disjointness, ownership or a callable guarantee. A source `!` is not a runtime test. Keep possible absence on the operation until a real refinement, a default or a destination capable of absence. Diagnose at a required native value boundary that cannot represent it. Do not weaken a public signature.

The prohibition on unchecked escape concerns **what a use can establish**. A type-only utility may match a signature with a wildcard such as the one in `ReturnType` if the selected result is independently checked. A result still depending on unchecked `any` cannot be invoked, read as a concrete value, exported as a checked promise or used to transfer a resource. Do not reject a whole library for an unrelated wildcard or accept an untyped foreign result because the consumer wrote an annotation.

## One interpretation of notation

| Written form | Meaning |
| --- | --- |
| `number`, `boolean`, `string`, `bigint`, `null`, `undefined` | Built-in domains; see G1 for defaults and the one absence rule. An unsuffixed numeral is not automatically a machine integer. |
| `@tsonic/types` | Selected declaration module for G1 scalar domains, `Struct`, `FixedArray`, `Fin`, `Owned`, `Borrow`, `BorrowMut`, `ReadonlyRef`, `Ref`, `Out` and `TypeConstructor`. It also supplies the [type test](language/G0-language-foundations.md#runtime-type-patterns) `is` and its type-argument wildcard `_`. Where a scalar conversion or fixed-array construction exists, its value declaration is a separate binding from the type. |
| `@tsonic/core` | Selected operation declarations: `defaultvalue`, `operator` selectors, `comptime`, `comptimeif`, `compileerror`, `unroll`, `fieldsof`, `move`, `sharedborrow`, `mutableborrow`, `readonlyref`, `readwriteref`, `writeonlyref` and `unsafecontext`. |
| Library operations and protocols | `Symbol.dispose` is the selected release protocol. A library can require a typed quotation at an exact parameter. Matrix, MapFor, attribute builders, pointer arithmetic, layout queries, launch, job completion and synchronization do not introduce new keywords or name-based rules. |

These are logical module contracts, not a claim about present npm packages. Only the actual selected definitions in the compilation environment confer the listed roles. Renaming an import preserves identity. Importing another package with the same spelling, imitating the type, aliasing a value into ordinary storage or augmenting an interface grants nothing. A type-only import cannot be invoked. A direct reference to an intrinsic needing special syntax must be used in its declared role; it is not a first-class substitute for a function. Ordinary function aliases preserve the callable contract.

```ts
import { int32 as count } from "@tsonic/types";
import type { int32 } from "@tsonic/types";
import { comptime } from "@tsonic/core";

function next(value: int32): int32 { return value + 1; }
const a = count(3);
const b = next(a);
const c = comptime(next(count(3)));
```

`a` is a native conversion; `b` is an ordinary call returning `int32`, not an exact type argument because its input happens to be known. `c` is required to be the exact `int32` value four. Renaming a different, ordinary function to `count` changes the selected definition, not that function's meaning.

## Rules at the seams

The following are source rules. No JavaScript output setting can change them.

1. **Source selection.** Files and declarations come from the explicit project. Resolve the actual module and keep side-effect imports. Type-only uses need no live import. Retain initialization dependencies and source order, including cycles; do not invent a startup schedule. Top-level await in a module is suspension, not an ES version check. An operation needing a specific external module environment must have that binding.
2. **Declaration order.** Default parameters see earlier initialized parameters and the enclosing scope, not declarations introduced in the function body. A supplied absence selects a default like an omitted argument; preserve the written argument and its effects. Derived instance initialization follows successful base initialization. Evaluate instance field initializers in declaration order before constructor-body assignments, including parameter-property assignments. Reject an early read of an uninitialized slot. No implicit default store from a definite-assignment assertion. An override cannot silently replace stored base state. A declaration-only refinement adds no store and must preserve G1's access rules.
3. **Checks cannot be disabled.** No suppressed diagnosis, permissive project setting, error recovery type or “transpile only” result authorizes a checked program. The input validator rejects bypasses; the checker enforces language semantics even when an ordinary TS project would have ignored an error. No JavaScript or implicit ambient input supplies missing authority.
4. **Selection precedes erasure.** Resolve type/value namespace, declaration, role, overload and actual substitution. One specialization can change the selected call without changing syntax. An overload cannot become a different operation merely by changing declaration order among competing scalar candidates. Function arguments, unlike constructor arguments to higher-kinded parameters, still execute normally.
5. **Evaluation.** Check declarations, including uncalled ones. Check both arms of runtime branches. G2 alone controls conditional static demand. Do not use control-flow optimization to forgive invalid source. Quotes preserve selected declarations without live calls. A required static operation cannot consult ambient runtime state.
6. **Data, access and failure.** A type saying where a value came from is not a right to overwrite the slot. Check aliasing when the view is created, obligations at their source transitions, and results at every exit. Index validity does not grant access. G0's failure ordering and G4's ownership rules apply to a selected operator exactly as to a call.
7. **Type families.** `F<T>` is a type application, not execution. A concrete extent is one exact unsigned value, not a constructor and not an arbitrary `number`. Only the bounded rules in G3 are dependent checking. No user theorem prover, inversion of type functions or implicit operation search.
8. **Truth at the use.** G0 checks each advertised entry against the implementation, including methods and constructors. A predicate must establish the branches it promises. G1 defines the observable categories, not the runtime of the compiler. A possible mutation invalidates dependent facts across every kind of refinement, not only an index check.
9. **Lifetime at the boundary.** The callee receives all actuals before evaluating defaults. Installed outputs remain the callee's responsibility until the call returns successfully. A returned operation can still fail later. G4 determines cleanup at each boundary, not through hidden history. G0 restricts the escaping failure value as well as the control transfer.

### Parameter names and storage

All parameter names belong to the parameter scope. Install bindings in formal order. A default may use the receiver where available, an already initialized parameter or an unshadowed outer declaration. A later or self parameter shadows an outer name **before** that parameter is initialized. Reject an actual early read; do not resolve it to the outer name. A closure created there need not read its captures until invocation. Body locals are not in this scope.

```ts
const limit = 12;
function valid(size = limit) { const limit = 3; return size; }
function invalid(size = limit, limit = 3) { return size; }
```

`valid()` uses 12. Reject `invalid` at the earlier read of the later parameter. A supplied later argument may already carry a cleanup obligation under G4. That does not make its **name** ready to read.

## Module initialization

Binding is not initialization. Retain all resolved edges. Type-only declarations and bindings used exclusively in erased positions do not run a module. An explicit side-effect import, live value import or value re-export does. A renamed re-export preserves the intervening modules, not just the last definition. Use these edges for source initialization, not a printer's import-elision flags.

Determine live imports from the checked module, **not** from a list of observed calls. A reference confined to an inactive static arm contributes no live use. A use in a runtime branch or a still-possible arm of an open definition does, even when none of today's calls reaches it. For example, a function imported only to call it in an exported generic's conditional live body still requires its module. Resolving the same name solely in a type query does not. An explicit side-effect import requires the module in either case.

On live entry, visit dependencies in written order, each module once. Reaching an already active module does not run it again. A live dependency outside a cycle must complete successfully, including any top-level await, before its importer starts its body. Failure does not deliver initialized exports or cause a second attempt through another edge. Check each module's own body in source order; an initializer cannot read its destination before installation. The root list selects files for checking; it does not choose a privileged first execution. Do not depend on an order between unrelated entries.

For a group of modules connected in a cycle, no member may rely on a particular peer having run first. Bindings of ordinary function declarations are available before any member starts. A stored variable, class, evaluated initializer or result of an await is not. During initialization, check the reads required by actual calls and callbacks as well as direct reads. A read needs a definite prior installation on every admitted path. A peer's completed initialization is not such evidence inside the cycle. Do not infer order from the list of roots or silently insert a check. Reject a required completion dependency within the same cycle. An independent suspension grants no additional ordering. Once the group completes, these restrictions on early reads no longer apply.

```ts
// a.ts
import { read } from "./b.js";
export const a: int32 = read();

// b.ts
import "./a.js";
export function read(): int32 { return b; }
export const b: int32 = 1;
```

Reject the read of `b` through `read`: the declaration of the function is available, but its input is not guaranteed ready. Entering through `a` could complete `b` first; entering through `b` reaches the call in `a` first. Returning `int32(1)` directly works, as does moving the call into an exported function used only after startup. Removing the back edge makes the original call valid.

This also applies **without** a static cycle: a dependency can call back into its caller, or a module can invoke a stored closure before its captured slot is installed. Check the reads when invoked. A reference to a declaration is not an invocation. No new startup generator, hidden first-use initialization, assumed global teardown or permanent owner leak is authorized. A module cannot leave a live obligation in global storage without an established release contract.

## Completeness

A successful concrete use has all required answers. An open generic may have a typed parameter-dependent answer and its conditions. A deliberately inactive arm retains syntax and declaration checks, not a fictional selected operation. Neither is a missing answer. Unavailable external facts block only uses that need them. An unavailable implementation is never a reason to change a language rule.

The language does not promise general TypeScript compatibility, target availability or a particular representation. Frontend acceptance is the complete checked program described by the [LLD](LLD.md). Runtime support, public ABI, optimization and measured native cost are later decisions. Use [Testing](TESTING.md) to distinguish a source error, missing input, resource stop, implementation gap and target limitation.
