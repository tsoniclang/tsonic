# First target: JavaScript source

The acceptance proof is an **executed emitted project**, not an AST snapshot,
the old TypeScript emitter or a hand-translated file. This document specifies
the independent consumer to build after frontend acceptance. Alternatives
for Rust, Mojo and CIL are compared in [Study](STUDY.md); none is needed to
build or use this target.

## One entry

Input: an accepted `CheckedProgram`, explicit roots, an ES module execution
profile (Node for the first reproducible run), and concrete provider mappings.
Output: either a complete owned list of relative output paths, source text
and an entry manifest, or target diagnostics attached to original uses.
The pure target returns data. The driver validates paths, writes the project,
launches the test entry and collects observations. No output files before
the entire result succeeds. No plugin with access to checker internals,
second parser, ambient global lookup, VM inside the checker or alternate
embedded JS emitter.

1. Starting at the actual application entry or chosen concrete library
   exports, walk selected runtime dependencies once per entry identity.
   Include constructors, closures, interface deliveries and their selected
   method entries, field initialization, active cleanup,
   handlers, native bindings and suspension completion. Do not traverse
   discarded candidate bodies as calls or execute a module constant again.
   A generic library requires concrete uses to emit; a checked template is
   not an erased all-purpose JS function.
2. Assign stable local names by bound identity; preserve authored public names
   and diagnose collisions for which the output interface has no solution.
   Map modules to ESM paths, including valid cycles of declaration-only
   imports. Generate an explicit launcher that invokes `main` once. Importing
   a library alone performs no application work. Enforce the
   [loading contract](BOUNDARIES.md) for the whole dependency chain,
   not just the generated modules. Reject unsupported bindings before
   output, never by inserting a first-call initialization guard.
3. For each concrete signature and storage path select a single physical
   representation. Check feasibility across callers, returns, closures and
   errors, including representation joins. Do not widen every caller because
   one foreign operation needs a different representation. Validate a provider
   before emitting anything that depends on it.
4. Lower the original source in its actual use context. Bind a temporary for
   a repeated effectful subexpression, never re-evaluate it. Print with
   correct precedence, safe string escaping and module specifiers. The
   printer consumes JS constructs; it never queries source types by spelling.
5. Test using a fresh consumer of the public checking package and the JS
   package. Run emitted files in a new process with only declared runtime
   dependencies. No compiler installation or source inspection at runtime.

## Representation decisions

| Source requirement | JS implementation and required control |
| --- | --- |
| 8/16/32-bit arithmetic | Use exact Number intermediates where safe. Mask or sign-extend to the width, use `Math.imul` for the low 32 bits of a product; unsigned 32 uses `>>> 0`. Check division faults and shift counts before incompatible JS operations. Preserve left-to-right order. |
| Checked integer arithmetic | Test range before truncation. A rounded Number product is not overflow evidence unless the threshold decision is exact. Use a proven integer threshold or exact operation. Never use the wrapped result to infer overflow. |
| 64-bit signed/unsigned | Emit exact BigInt literals and operations, normalize width with `BigInt.asIntN` / `BigInt.asUintN` where required. No Number intermediate, implicit mixed arithmetic or safe-integer cap. |
| Floats | Emit the selected bit-equivalent value; round at **every** binary32 result boundary. A binary64 intermediate needs single-rounding justification. For a wide integer to binary32, round magnitude using leading bits, lost-bit and ties-to-even before converting an exactly representable significand; do not round an already rounded Number. |
| Boolean, text, absence | Native booleans and well-formed text. One empty value (`null`) for source absence; map foreign absence only at declared boundaries. No truthiness. Preserve separate presence information in a collection when its API distinguishes missing entries. |
| Value and identity | Fixed fields by declared identities. Transfer changes the compiler's future uses, not runtime ownership flags. Emit real component copies where required for independent mutation. Logical object identity survives a move. Never use a shared JS object as an implicit copy of mutable state. |
| Fixed array | Dense typed storage when it matches the scalar contract; typed fixed components otherwise. Check a dynamic index before access. Length zero means zero elements. Never accept JS out-of-range `undefined` as a successful typed read. |
| Alternative | Use a direct disjoint representation only if it distinguishes all live cases. Where two source alternatives coincide physically, retain the minimum necessary **closed** case information at injection. No generic runtime type descriptors, constructor-name probes or tags for a monomorphic result. |
| Generic/overloaded call | Direct selected function for each known concrete implementation. An interface input stays a slot call. No exported overload dispatcher, runtime type argument, operator registry or HKT interpreter. Share an implementation only for demonstrably identical operations and representations. |
| Interface call | Follow the checked delivery and receiver slot. Use a direct call when the implementation is proved, otherwise a closed selection among supplied implementations, for example a statically indexed function with its actual receiver. No property search, class-name tests, per-call wrapper or extra data on ordinary concrete values. Preserve the active payload for cleanup. |
| Callable value | Evaluate the checked callee once before arguments. Invoke the supplied value with its actual environment. Preserve captured storage, effects and lifetime. A known value may become a direct call; no universal delegate wrapper or dispatch by argument type. |
| External operation | Import the real authorized implementation. No native symbol guessing, fabricated polyfill or JS execution of `unsafe`, `comptime` or decorators. |

A JS binding is not in itself a writable reference. Lower each place as a
target-private address calculation with one evaluated base and any actual
indices. Do not expose a runtime `{get, set}` object for a loan.

- A statically selected field can travel as its base to a function whose
  selected field access is direct. A fixed-array element can travel as base
  plus validated index. Derive access from the source place, never from
  whether an object happens to have a field with that name.
- A projected union payload designates the real active storage. Preserve
  its enclosing case, including for two arms with identical JS carriers.
  Use the existing proof; no second test, temporary copy or delayed
  writeback. A write before an error remains visible to the handler.
- For a scalar local without an address use direct substitution at a known
  invocation when all paths, alias relationships, evaluation order and exits
  are preserved. Otherwise the target must identify one stable addressable
  home for that place for its actual lifetime. Do not allocate a cell at
  every call, build a proxy, use post-call writeback or silently box all
  locals. A location that cannot be realized within the contract is a
  target gap; never tell the user the valid source is illegal.
- A borrowed result must designate actual live storage, including any
  branch-selected location. A conditional choice of two objects can return
  the selected object for field access, but returning the current contents
  of a scalar field cannot implement a mutable loan of that field. Retain
  the selected address across the call. Reassignment of the whole referent
  requires its actual parent location, not just a copy of its object handle.
- Plan calls and locations over recursive groups. Do not clone a function per
  operand value, recursively inline indefinitely or make unrelated exports
  slower. Guard code size and count extra allocations against a handwritten
  JS equivalent. No hidden dynamic fallback when a plan is unavailable.

### Example of a concrete output obligation

For the `tick` example in [HLD](HLD.md), a possible single-use output is:

```js
function advanceRed(pixel) {
    pixel.red = (pixel.red + 1) | 0;
}

export function tick(pixel) {
    advanceRed(pixel);
    return pixel.red;
}
```

Starting at 41 the return **and the caller field** must both be 42.
A helper called with only `pixel.red` cannot implement this. A test must
also observe a write before a throw, a sibling field staying unchanged,
and exactly one evaluation of an effectful base. This is an output
illustration, not a code-generation recipe keyed on a function name.

## Exits and concurrency

Use structured control and JS `try/finally` where it matches the checked
exit sequence. Publish a result only after required cleanup. Old owners,
temporaries, partially installed fields and guard release belong to exact
paths; handle finally replacement of a pending return. No GC finalizers,
WeakRef timing or per-object tracking for ordinary values. An explicitly
selected shared-ownership library must implement logical last release and
upgrade independently of heap reachability.

A synchronous mutex requires an actual provider for its execution domain.
Do not block an event loop and call that cross-thread exclusion. A provider
that cannot deliver same-owner failure, true contention or supported
handoff cannot advertise the corresponding domain. The same applies to
task cancellation, generator close and disposal. A JS Promise alone does
not implement cancellation. Native JS control constructs are appropriate
only if their start, suspension, result, error and close observations match.

The baseline proof uses a standalone ESM project with no native deployment.
Provider-dependent cases require both a tested provider where offered and
a precise missing-provider diagnostic. An unimplemented ordinary location,
a numerically wrong lowering, a missed release or a missing body is **not**
an acceptable negative test for a required executable case.

## Cost and independence

For each operation compare emitted work with a handwritten implementation
of the **same behavior**. Record exact runtime, input, verified results,
call counts, unavoidable allocations, output size and repeat timing. Negative
controls: no interpreted type metadata for static calls, no precision lost
to Number, no unrequested deep copy, no log/throw work on a successful
access path, no blanket mutable cell, no origin/lifetime monitor. The
workspace's native cost rule applies; explicit compatibility ceilings are
not budget for ordinary source operations. A functional example is not a
performance result.
