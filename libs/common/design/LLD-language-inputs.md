# Language inputs for the common libraries

This entry applies to common, globals-native, node-native, globals-js,
node-js, platform-csharp,
platform-js, platform-mojo, platform-rust, json, memory, simd, pointers and
gpu, including the Tsonic programs that exercise them. The shared language
defines name resolution and character operations. The module and external contracts define
module selection and the evidence a native reader must supply.

## Generic inputs and public names

The [generic contract](../../../compilers/shared/design/hld/generics.md)
requires two library changes.

### Arithmetic interfaces

The source of these definitions is the ordinary library part of
`lang:capabilities`. The shared language module supplies them so that
a project with no common prelude can import the same declarations.
`lang:all` re-exports their identities. Do not place shadow copies in
`common:prelude` or give these spellings compiler roles.

```ts
import { operators } from "lang:arithmetic";
export interface Add<R = this, out Out = this> {
    [operators.add](left: this, right: R): Out;
}
export interface Subtract<R = this, out Out = this> {
    [operators.subtract](left: this, right: R): Out;
}
export interface Multiply<R = this, out Out = this> {
    [operators.multiply](left: this, right: R): Out;
}
export interface Divide<R = this, out Out = this> {
    [operators.divide](left: this, right: R): Out;
}
export interface Remainder<R = this, out Out = this> {
    [operators.remainder](left: this, right: R): Out;
}
```

Both defaults refer to the subject. `Multiply<int32>` fixes the second
operand and leaves the result equal to the subject. Only the public slot
determines the result. The five existing common interfaces Allocator,
Observer, Upload, Monitor and Address have named requirements and retain
their existing declarations.

### Removing null

Define the alias once in `libs/common/src/nullable.ts`.

```ts
import { NonNull } from "lang:capabilities";
class Cell<T> {}
export type WithoutNull<X> = Cell<X> extends Cell<(infer T extends NonNull) | null> ? T : X;
```

Add `export type { WithoutNull } from "./nullable"` to `src/prelude.ts`.
The private nominal head makes the argument a stored type pattern. No
program constructs a Cell. The residual must exclude null and reconstruct
the original union. Thus `WithoutNull<int32 | string | null>` is
`int32 | string`, `WithoutNull<null>` is `never` and `WithoutNull<int32>`
is `int32`. An unresolved input stays deferred.

Use this alias whenever common or a module derives a type by removing null
from another type. The present sources declare optional inputs, stored
values and callback results with `| null`. They have no existing generic
null-removal alias or conditional to replace. Keep those optional values,
run-time checks and API contracts intact. Check the alias with the actual
prelude and from an explicitly importing module.

## Source and target selection

Use the implicit `lang:defaults` of an omitted `autoImport`. An explicit
list replaces the defaults. Import every other language name from its
home module in the file that uses it, including decorators and compile
time operations. Preserve local bindings, native imports and field names.

Convert a single-character text literal with `char` before reading its
numeric code, including escaped characters. For example, compare the
digit with `char("0").code`. Keep the selected width and preserve the
existing cursor behavior. At a position keep the null check and compare
its numeric code to the full scalar, including delimiters and digits.
For a named Thread owner pass the owner to join with an explicit move.
Do this in an unselected function too. Its body still has to type-check
before a writer decides which operations the entry reaches.

Each step over text supplies one `char`. Read `.code` when the consumer
takes a scalar number. Keep the original order, one advance per character,
and the original byte and position accounting. A loop that only counts
characters needs no conversion. A position can still have a null code.

The JavaScript packages import their additional language names at the use
site. An ASCII grammar tests the full scalar before it narrows a digit.
Use code8 only for a proven ASCII character and code16 only for a proven
single UTF-16 unit. Preserve rejection and replacement on other input.
Keep UTF-8 byte counts separate from scalar positions.

All four targets share hash/engine. A retained byte loan becomes a list by spreading it once. On JavaScript
only equal, digest, mac and derive have selected files under hash. The
incremental state and snapshots follow LLD-crypto sections 6 and 9.
Do not forward Engine to the platform or duplicate the byte collection
in a consumer.

Use a native fixed member as a value. Only the reader can establish a
fixed member. Leave getters, methods and variants with payloads as calls.

A selected file names every native input by a relative path with its
extension. The reader supplies the native signature, effects and conditions.
The shared form owns portable signatures. A matching stem confers no
binding or call guarantee. Retain the separate contracts of runtime roles.

* The Rust platform imports `./native.rs` in the existing platform module.
  The wrapper around prepare carries the spawn obligation. The reader
  supplies the signal owner and both fallible operations.
* The private GPU scalar module selects `./math.mojo` or `./scalar-host.js`.
  JavaScript number arguments are exact widenings of single precision.
  Convert the rounded result back at the scalar boundary. Keep device
  availability and uniformity as requirements on the Mojo reader.
* SIMD cost measurements use `./control.mojo` and `./control.rs` on their
  respective targets. JavaScript takes ordinary number arrays across
  `./bench.js`. Convert before measurement and return the entire result
  for checking after measurement. Keep the same sample counts, operations,
  order and bounds checks. Never expose the writer's slice representation.

Native reader omissions are diagnosed at the import or use. Do not replace
missing evidence with handwritten effect promises or new unsafe calls.
Check the batch with the shared compiler. Execution on each target requires
its reader and support for characters in its writer.

## Native contracts on declarations

Apply the external contract to every library, including the sources made by the
host generator. Supply each authored fact once with `attr(native(...))`
on the declaration. Select a class member by name and signature where
needed. Put input facts under the parameter name and keep the position
of every byte count. State transfer capabilities on the class.
Both `task.suspend` signatures require `thread: "any"` and `executor: "caller"`.
Registration can reenter during the call. Registration, delivery and detachment
use the calling thread's executor, including on a worker. The resume operation
belongs to that local handoff. It grants no permission to cross a thread.

A bodyless operation needs a checked role, a resolved binding, an archive
symbol or a reader that knows the native item. Shared signatures replaced
on all targets must agree with each selected implementation. An imported
JavaScript module keeps its ordinary declaration input. Never infer an
operation from a nearby file. Keep the independent inventory of required
platform capabilities separate from the declarations that provide them.

Generate one source module per wire group. Apply the same thread,
retention, failure and span checks to installed code and generated
clients. Stage and check the source bytes directly. Do not inject extra
facts during a test or restore missing metadata when packaging.

### Allocation identity and the Rust pointer carrier

Implement Rc.ptrEq and Arc.ptrEq by comparing the two Allocation
handles with `===`. Their handle contracts declare identity on every
platform. This needs no member binding or native method alias. Part
14 admits a qualified native binding for a free function selecting a
static method. It does not admit one on an instance member.

Use platform-rust LLD §14's runtime role `pointer.Pointer` for the
carrier of cast, offset, read, write and the common address operation.
Retain the declared element bounds and the individual access contracts.

### Text bindings and nullable results

The four Rust text bindings in libs/platform/rust/src/text.ts run on any
thread without reentry. They retain no inputs. Under the language text
size limit, unitLength and scalarAt cannot fail. At a non-boundary
scalarAt returns null. Keep the failure paths of sliceUnits and
scalarText, which construct text. Bind the four functions directly to
the existing native/text.rs exports.

For byteCount, ask the selected text units implementation for utf8Length.
Declare the portable function in text/units.ts so that each target can
supply its implementation by signature. A re-export in the portable file
would require the same declaration on every target. The portable body
calls the scalar counter in text/width.ts shared with JavaScript.
Rust and Mojo use their existing UTF-8 unit length. C# binds its native
UTF-8 count. JavaScript and evaluation add the UTF-8 widths of the
scalars in one pass. Share the width calculation with the encoder.
Positions continue to use native units. Counting never constructs an
encoded buffer and introduces no compiler knowledge of library names.

In the Unicode client, evaluate a parse or decode once and test the
result for absence before comparing its payload. For example, for
`const n = parseInt32("+0010")`, reject `n === null || n !== 10`.
Check inputs expected to fail directly against null. Preserve the
rounding, signed zero, boundary, malformed input and context cases.

### Target dependencies of shared imports

The performance clock alone imports idle from the executor broker.
Keep idle accounting there. The tasks module exports suspension,
background work, microtasks and failure reporting. It must load on
JavaScript without the native readiness broker. Check detach in the
task client and idle accounting in the performance clients.

Use the signatures of common/contracts/gpu.json for the JavaScript
platform module. Keep queue and allocation identity opaque. Keep
queue, buffer, room, graph, point and pinned storage on the program
thread. A claimed completion moves to its observer. Return the
metadata records read by common/src/gpu. No JavaScript call constructs
one of these handles. deviceCount returns zero. All other operations
throw "There is no GPU device" immediately. No native implementation
or CPU execution of a kernel is involved.

The two Rust WaitSet notification methods use their declared names
notifyOne and notifyAll. Allow non_snake_case at each method alone.
Their bodies still invoke the corresponding standard condition variable
methods. The external contract permits no instance member alias.

The common prelude supplies TypeAst, TypeReference and FunctionAst.
Only SIMD or JSON packages without that prelude need to import the three
together from the common graph module. These three declarations
identify one graph for ast and code requests under the syntax tree interface.

In `src/ast/types.ts` include `RefinedType` in `TypeAst` and expose it
through `src/ast.ts`. Like the other alternatives it is a reference class
with a private constructor. Its single field is `readonly base: TypeReference`.
The reference denotes the underlying scalar in this graph. The reference
to the named type itself retains its full identity. Aliases of one
refinement compare equal with `same`. Its base and different refinements
compare unequal, including when the printed names agree. No executable
predicate, sample value or callable reference belongs in the description.

## Row cleanup, worker notification and Rust host contracts

The failure, concurrency and public contracts require release failures to pass through a drop hook
without a written throw. Rows.clear and Rows.close share one drain.
Removal validates its argument before unlinking. The drain already owns
a live tail. Unlink it directly, then end the row in storage. On the
ordinary path walk the tails in a loop. In finally, visit any remaining
tails in two halves, with the second in finally even if the first fails.
The slot count bounds the number left. Stop at an empty tail, skipping
holes. This uses logarithmic stack space after a failure. Reset the links
and the free head in a final cleanup. The last failed release wins.

Keep pooled dispatch beside the target's notice delivery in
threads/notice. On native targets, register the ticket before submission
and post it in finally. On JavaScript, reach the unsupported submit
declaration directly. Importing threads alone needs no native readiness
broker. There is no local replacement for a cross-thread job.

Under the external contract the Rust claim and damaged operations run on any thread.
Neither retains its argument, reenters or reports a failure. Claim writes
the error contents. Stack capture runs on the program thread and can
fail. Cloning a host Handle retains its object on the program thread
without retaining the receiver loan. Neither operation reenters. Clone
cannot fail. None of these four calls needs a caller precondition.

## Programs transferred from the shared case catalog

Keep each distinct client of the ordinary libraries in test/contracts/language
under its original group and case name. Its source imports the actual
library declarations. Use lang:all for the language bindings. Use the
common pattern literal function for slash literals. A file of observations
beside each group keeps the input calls and expected results, source
locations for refusals, and module paths for programs with multiple files.
The relative path and name identify the original case in the shared test plan.
Compare common:wrapping against a client re-export under unrelated names.
Check all five operations on each width, generic sums and products on
Wrapping and a user-defined class, and a same-named ordinary function.
Check the boundary, the first overflow and signed minimum. Include powers
with exponents zero and one. Reject ordinary constant overflow in an
untaken arm and after substitution. Keep the division and shift checks.
A function of common:checked checks one specified operation. Nested
arithmetic needs its own call for each checked result. No client selects
an overflow mode. Use the class declarations and the receiver methods of
the imported libraries for ownership, checked indices and synchronization.

The examples of JSON, XML and SQL stay with the graph clients. The
fallback tests widen the parameter of a private copy of each example and
check the failed constant request and the original throw. Keep the
comparison of generated checked arithmetic with the same integer widths,
signedness, arguments and results as the ordinary arithmetic generator.

Run the four generated forms with both Arc and Rc as independent
handles. Repeat the maker handle when a nested task or sequence needs
its own. The generated clients use the same seeds, guarded and unguarded
bodies, expected refusals and final count as the shared comparisons.

Makers take no input. The maker callback and `produce` both return
`origins<T, never>`. The value carries no loan from the Arc or Rc handle.
Record births and ends at the case boundary under
the shared test plan. A repeated Arc or Rc still refers to one counted object.
Only the last handle releases it. Keep the constant text client here too. Apply split and join from common:text to the selected text and
check the same route count and fallback as in the shared test plan.
