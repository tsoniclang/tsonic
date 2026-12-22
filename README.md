# Tsonic

Tsonic is a strict language with TypeScript syntax. Its frontend checks
source in memory and exposes one read-only program to independent targets.
It has no runtime dependencies. TypeScript builds the initial compiler and
checks test clients. The independent [JavaScript target](https://github.com/tsoniclang/tsonic-javascript/tree/feat/javascript-emission)
can emit the combined compiler, which then rebuilds itself with Node.
See the [verified scope and open checks](spec/current/PLAN.md#javascript-build-status).

## First checked program

The frontend accepts an explicitly selected module with one exported
`main(): void`, or `ProjectRoot.library([firstKey, secondKey])` for a library
with no implicit call. Named imports and re-exports follow relative `.js`
paths and explicit package mappings, never physical file locations. Private
helpers are checked in every reached module. Fixed positional signatures,
overload declarations, open function templates, transparent generic aliases,
unions and function types can be inspected through the public reader.
Module constants such as `export const width:uint32 = base * 2;` can
refer to other constants, even across files. They expose a checked value,
not a module startup function. The scalar evaluator handles strings,
booleans, absence, exact numeric operations and conditional evaluation.
An explicit `comptime(1 + 2)` also publishes a typed value inside a
function. Immutable scalar locals can supply its inputs; runtime parameters
and mutable storage cannot. Required evaluation can call selected
functions and static methods with scalar arguments, including concrete
generic calls. Each specialization resolves its own static requests:
for `function test<T>():boolean{return comptime(is<T>(1));}`,
`test<int32>()` returns true and `test<string>()` returns false.
Evaluation supports loops, recursion and writable arguments referring
to the evaluator's own locals. For example, `const width = comptime(square(8));`
can use a later `function square(n:int32):int32{return n*n;}`. Ordinary
calls outside that request stay ordinary. The checked constant reader also
exposes fixed arrays and nominal products. A prohibited operation on the
executed path rejects the request.

A static generic parameter fixes a typed integer or boolean, not a runtime
operand. Its scalar domain can be a transparent alias such as
`type Width=uint32`. For example, `function scale<N extends comptime<uint32>>(x:int32):int32
{return x << N;}` shares one checked instance for `scale<3>(x)` and
`scale<0x3>(y)`. The arguments `x` and `y` are still evaluated at their
respective calls. A direct call can use a literal, an outer static
parameter or a named constant, including an imported one. With
`const bits:uint32=3;`, `scale<bits>(x)` selects that same instance.
A nominal input can also supply a static parameter by inference. Inside
a body, a named constant can also set the shape of a local annotation,
construction or type test, as in `new Dim<bits>()`. In declarations the same rule
lets `type Three=Dim<bits>` and `Dim<3>` name the same type. If the initializer
uses a checked call, the checker waits for that value before matching
overloads or interface implementations. A fixed array carries its element
type and static extent in its checked type arguments.

A class introduces a distinct nominal type and a constructor binding.
A higher-kinded parameter accepts a type constructor. For example,
`type Twice<F extends typefn<1>,T> = F<F<T>>` turns
`Twice<Box,int32>` into `Box<Box<int32>>`. The reader retains the
actual supplied constructor, even for a transparent alias.
The checker handles interface bounds and
[interface values](spec/current/GENERICS.md#interface-values). On a use
that delivers a concrete value to an interface, `interfaceDelivery()`
identifies the source type, interface and access. For a closed delivery,
`requirementAt(slot)` and `implementationAt(slot)` pair each requirement
with the selected executable entry. For example,
`class Pixel implements Drawable` must have a public instance method with
the exact signature of each requirement. The reader exposes the selected
method through `implementation(head, requirement)`. A generic body such as
`function draw<T extends Drawable>(item:T):int32 {return item.draw();}`
selects the declared requirement and retains its `requirementHead()`,
not a guessed implementation. The checker validates interface bounds
on type applications, including through aliases.
The core `@reference` decorator enables identity comparison, not copying.
A value class can opt into `Copyable` for explicit `copy(value)` or
`ImplicitlyCopyable` for ordinary value binding as well. Both require
matching copy rights on every stored field. A function such as
`function clone<T extends Copyable>(value:T):T{return copy(value);}`
can use that permission even with no callers. A type alias or class with
the same bound rejects a noncopyable argument.
The checker resolves field selection, private access, and constructor
initialization across branches. For example, `new Pixel(3)` selects the
constructor of `class Pixel { red:int32; constructor(red:int32){this.red=red;} }`.
An instance method reads its receiver, implicitly or through the explicit
first slot `this: Pixel`. A static method selects the class, not an instance.
Neither adds a positional argument. A declaration such as
`static [operators.multiply](left:Row,right:Column):int32` on either
operand's class participates in `row * column`. A selected operator use
points to that declaration and both operands in their written order.
It has no runtime property lookup or implicit receiver.
Nested blocks, local `const` and
`let` bindings, deferred initialization and straight-line reassignment
are checked in source order. Compound assignments require an initialized
writable path, including through nested fields. A use exposes the local it refers to,
including when the same name is shadowed. A parameter or receiver such as
`this: mut<Pixel>` takes exclusive access. `edit(p.red, p.green)` can take
two writable fields, but `edit(p.red, p.red)` cannot.

An exact `is<T>(value)` test partitions the possible source types rather
than checking a target representation. After `if (x === null) return;`
a parameter of type `int32 | null` is read as `int32` but still stored as
the union. A `mut<int32>` argument addresses that payload; a
`mut<int32 | null>` argument addresses the whole slot and can clear it.
The same rule applies within expressions: `x !== null && x > 0 ? x : 0`
uses the present case in both the comparison and the selected result.
A whole-slot write between the test and the read needs a fresh test.

`move(value)` transfers a local owner, even when the value is a scalar.
Reading it again requires reinitialization on every path that reaches the
read. A plain write to a mutable binding after a move reinstalls the owner.
The checked operation distinguishes transfer from a copy and records the
original binding. A borrowed parameter cannot be moved.

An `if`/`else` checks both arms but only combines facts from the ones
that can continue. For example, after `if (flag) return 0; else x = 1;`,
a later read of `x` is initialized. Each block has its own scope and exit
range. A return exits every enclosing block; a nested block that falls
through does not exit its parent. A classic `for` or `while` exposes its
initializer, test, step and body by role. The checker joins states that
can return to the test and binds each `break` and `continue` to its
actual enclosing loop. A loop cannot select an overload on the assumption
that its own choice preserved an earlier presence check.

An open template has a checked body, not an executable entry. Functions can return
boolean, text and absence expressions with strict equality, logical
short-circuiting and conditionals, or a named concrete function. The checker
distinguishes parameter reads from copies into owned results. A function
declared to return a value cannot fall through.
Calls with fixed read or exclusive parameters can select a concrete overload or invoke
a function value. The reader distinguishes the two; a callback parameter
does not identify a particular caller's function. A call on `Box<int32>`
requests an entry for the selected member at that containing type. The
same syntax node can have a definition context and several concrete
contexts; use the selected entry's context to read its concrete types.
Function, method and operator selections also retain their own type
arguments. For example, both `combine(1, value)` and `combine(value, 1)`
infer `uint32` for `combine<T>(left:T,right:T)` when `value` is a
`uint32`. A template's selected overload stays selected after substitution.
The caller and the concrete entry expose the same ordered arguments through
`typeArgumentCount()` and `typeArgument(slot)`. The checker distinguishes explicit
type arguments from comparisons. For example, `is<Box<int32>>(value)`
has an exact nominal pattern and one read argument.
`is<Pair<int32, _>>(value)` accepts any second argument of that
declaration. The result narrows to actual input alternatives, not to a
type containing a wildcard. A test on `pair.left.value` narrows that exact stored field, not
`pair.right.value` or a second call with the same spelling. Replacing
`pair.left` invalidates facts about its fields. A mutable method can
change fields inside its receiver without switching the enclosing case.
The coalescing operator checks both
operands but selects the fallback only for absence. For example, in
`function count(input:uint32|null):uint32{return input ?? 4;}`, the
returned value and the fallback literal both use `uint32`.

Scalar annotations (`int8` through
`uint64`, `float32`, `float64`) and explicit conversions of established
numbers resolve to compiler declarations, not spelling matches. Integer
and decimal literals retain their spelling. The reader exposes selected
bits, including signed zero, without asking a target to parse source text.
Scalar arithmetic, bit operations, shifts and comparisons carry the
selected domain and overflow rule. For example, `checked(x + 1)` requests
an overflow fault for integer addition; the same operation outside
`checked` wraps. An invalid known shift count is a source error.
Omit the last `prelude` argument for the default vocabulary or pass
`false` to require explicit imports from `"tsonic/core"`.
The frontend returns an outcome. On acceptance, `program()` provides a
checked program that a target can consume directly.

```ts
import { Accepted, checkSource, EvaluationLimits, ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "@tsonic/host";

const key = new ModuleKey("app", "entry");
const bytes = new TextEncoder().encode("export function main(): void {}");
const file = new SourceInput(key, "entry.ts", "src/entry.ts", bytes);
const limits = new ProjectLimits(1, 31, 5, 0, 128, 21, 1, new EvaluationLimits(0, 0, 0));
const input = new SourceProject(ProjectRoot.application(key), [file], [], limits);
const result = checkSource(input);
if (result.kind() === Accepted) {
    const program = result.program();
    const entry = program.entry(program.root().entry()).value();
    console.log(entry.name(), program.type(entry.resultType()).value().kind());
}
```

The project bounds modules, source bytes, syntax nodes, diagnostics,
maximum active nesting depth, cumulative semantic work and distinct executable bodies.
Its required `EvaluationLimits` bounds executed steps, simultaneous evaluator
frames and cumulative storage bytes. This empty example evaluates nothing.
See [resource accounting](spec/current/implementation/P01/DIAGNOSTICS.md)
for the exact charges.
For example, `new ModuleMapping("app", "geometry", key)` routes imports
of `"geometry"` in package instance `app` to the supplied module key. Pass
the mappings as the third project argument. Each `program.link(node)`
exposes both the [immediate source and the original declarations](spec/current/implementation/P02/MODULES.md).
Read the [outcome and reference contracts](spec/current/implementation/P01/PUBLICATION.md)
for invalid projects, source errors, exhausted limits and cross-program reads.

## Build and test

Use Node.js 22.18 or newer. No sibling checkout is required.

```sh
npm ci --ignore-scripts
npm test
```

The test command builds the implementation, checks clients against its emitted
declarations, then runs the unit and architecture tests.

## Layout

- `src/project/` admits an inventory. Its file adapter is separate from the checker.
- `src/model/` owns portable data and algorithms, including source positions.
- `src/syntax/` scans and parses; `src/binding/` resolves modules and declarations.
- `src/types/`, `src/signatures/` and `src/check/` decide source meaning.
- `src/checked/` publishes the program and checks reference ownership.
- `src/platform/` provides the seed's typed text, number and storage operations.
  It makes no language decisions.
- `test/` mirrors the source owners. `test/architecture/` checks dependency and
  package boundaries.
- [Language and architecture](spec/current/README.md) defines the intended
  compiler. The [plan](spec/current/PLAN.md) and [verification contract](spec/current/TESTING.md)
  distinguish upcoming work from demonstrated behavior.

Add a module when it owns a real decision and can be tested on its own.
Do not create future phase directories or publish placeholder interfaces.

See the [engineering policy](docs/architecture/workspace-agent-policy.md)
and [license](spec/LICENSE.md).

## Export the portable frontend

After a strict production build, run `node scripts/frontend-project.mjs .temp/frontend-input`
with a new destination under an existing directory. The script exports
the same source inventory and library roots that `readFrontend` supplies
to the checker. The output includes `src/`, a `project.json` with external
contracts, and a separate `platform/` containing the Node host primitives
and their numeric bit carrier. An independent consumer supplies its own
runtime calling conventions and verifies provider loading before emission.
