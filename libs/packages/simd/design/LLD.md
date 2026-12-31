# Processor and device vectors

The SIMD library
owns the public contract. The ordinary package `@tsonic/simd` exports
Vector, Mask and nine whole-number functions from `src/index.ts`.
A GPU kernel uses these same two types. CPU use requires no GPU or
MAX library. Both classes are Plain and Copy.

## 1. Operations over lane snapshots

| Operation | Owner | Representation needed |
| --- | --- | --- |
| Count, get, mask queries and byte reads | common/src/simd.ts | Fixed array snapshots and checked subscripts |
| Binary arithmetic, multiply-add, comparisons, selection | common/src/simd.ts | Scalar operators on corresponding lanes |
| Sum, dot, min and max | common/src/simd.ts | Ordered scalar fold |
| Range and position validation, shuffles | common/src/simd.ts | Checked indexing and ordinary loops |
| Checked masked load | common/src/simd.ts | Active lane check, then the existing masked load with an acknowledged caller |
| Whole-number bit operations, shifts and saturation | whole.ts | Scalar whole-number operators |
| Stored vector and mask, conversion to another lane type and access under caller obligations | §2 | Keep the published obligations while selecting the representation |

The first six rows need no platform operation, compiler binding or
handwritten target code. Preserve both constructors and the source
snapshot. A numeric input uses its closed type throughout. Read the
lanes of each input once. An output owns independent elements.
The array model forbids copying an ordinary fixed array. Mutate the new lane
snapshot or initialize a new fixed array and give the finished values
to the result constructor.

Apply each numeric operation at the declared width on all targets. Addition,
subtraction and multiplication of whole lanes keep the low bits with the
lane's signedness. This includes each product and addition in multiply-add,
sum and dot. Use the three operations from `common:wrapping`. Select the
operation at compile time from the closed lane type, as for conversion.
For float16, bfloat16, float32 and float64 use ordinary scalar operations.
Keep division
faults and ordinary rounding including bfloat16. Use a product followed
by an addition for multiply-add. A comparison writes zero or one.
A nonzero mask selects the receiver. Fold sum in increasing order from
zero. Multiply before the dot fold. Start extrema with lane zero, so
an empty vector takes the ordinary array fault. Replace a candidate
only on strict improvement or a NaN. A mask of length zero has count
zero, any false and all true.

Check one-vector positions before the first indexed access. For two
vectors test the first extent before subtracting it. Never construct
twice the extent. Check start against count before subtracting it.
Check the entire affected range before a write. Only an active lane
needs an in-range source or destination. An all-false mask takes no
address even when the starting position exceeds the end. On repeated
scatter positions write in lane order. A checked masked load can use
the same acknowledged operation as other checked wrappers.

Require whole-number inputs for the nine whole operations. Validate
each shift distance at the lane width even if N is zero. A bitwise
complement of zero yields all ones. For signed lanes shift that word
logically by one for the maximum. For unsigned lanes all ones is the
maximum. Its complement is the minimum in either case. Saturation clamps the mathematical result before any
overflow. For positive y, x + y exceeds the maximum when x exceeds
maximum − y, and x − y falls below the minimum when x is below
minimum + y. For negative y, compare x to minimum − y for addition
and maximum + y for subtraction. In each case only compute the
corresponding safe threshold. Never negate the signed minimum.
Perform ordinary addition or subtraction only in the remaining range.

## 2. Storage and caller obligations

Under the library contract and the SIMD contract the public index re-exports Vector and
Mask from `common:simd`. The same definitions serve the whole-number
functions. The native attributes state all six obligations. Declare the packed type and the five
operations once in `common/src/simd.ts` alongside the consumers. They
have no separate platform contract or system implementation. The compiler checks the
same declaration facts and closed signature for any library. No writer
may infer a layout or an operation from the package, module, path or
spelling. A matching name alone confers no binding.
Use the checked `runtime` field of each declaration. The nominal role
is `simd.Packed`. Use `simd.pack`, `simd.lanes`, `simd.load`, `simd.store`
and `simd.gather` for the matching operations. Keep nominal identities
distinct even where two providers claim the same representation.

| Declaration | User | Exact work of the writer |
| --- | --- | --- |
| Packed<T,N> | Vector and Mask | Plain implicitly copied value with N consecutive closed lanes and scalar alignment. The mask element is uint8. |
| pack<T,N>(values) | Both constructors | Read the entire fixed array into independent storage. A later change to the source has no effect. |
| lanes<T,N>(value) | Vector.lanes and Mask.bytes | Construct an independent fixed array in the writer's actual element representation. |
| load<T,N>(values,start) | Vector.loadAt | Read exactly N consecutive elements from a caller-proved slice range. |
| store<T,N>(value,values,start) | Vector.storeAt | Write exactly the packed lanes into a caller-proved slice range. |
| gather<T,N>(values,positions) | Vector.gatherAt | Read exactly the indexed elements in lane order, preserving repetitions. |

A packed value cannot own a Tsonic array field and still have implicit
copy under the array model. Its closed layout determines both the element and
the extent, including when a target erases source types. Do not send a
second type tag, a runtime length, a layout address or a function
pointer from user code. A snapshot does not alias mutable storage. No
address survives the operation. These private bridges have no
independent system contract. None crosses the host service.

For loadAt and storeAt the caller proves the start lies in or at the
end of the slice and the whole extent fits the remaining count. For
gatherAt and scatterAt the caller proves all indices in range. For
maskedLoadAt and maskedStoreAt only active sums must be in range
without wrap. Preserve acknowledgement for all six in every build.
The writer's three unchecked bridges have no subscript instrumentation
even in test mode. The other three use the language subscript with
the indexed access contract instrumentation. An empty access never forms an address.

The target must retain accelerated execution of the supported lane
operations of §1. Use power-of-two SIMD blocks on Mojo including masks
and permitted fused operations. Use width-gated vector instructions
on .NET and the supported SSE2 or NEON blocks on Rust. Handle tails
without accessing padding. Skip a completely inactive block before
forming any address. Keep the same arithmetic and ordered reductions
on devices. Use exact typed array widths and bfloat16 scalar rounding
on JavaScript. No new public vector API or compiler language operation.
Extraction of the supported operations and the private bindings must
be verified in the four writers. An ordinary loop alone is no evidence
of native instruction selection.

Only Tsonic modules and descriptions ship. Remove package Rust and
C# build manifests and obsolete native implementation files with the
matching source inventory entries. Keep the test inventory and native
controls. The shared rules for native files continue to apply.

### 2.1. Numeric conversions

Use the code generator generator for `cast<U>`. U is a closed numeric basic
type. Construct an arrow with its scalar name from `ast<U>()`. The
compiler checks `x => int16(x)`, for example, against `(x: T) => U`
before using that arrow for each element. There is no conversion by
a generic name, no second native conversion and no runtime inspection
of lane kinds. Preserve scalar rounding, faults and NaN handling.

## 3. Checks

`test/values.ts` checks all twelve kinds, widths across native blocks,
slice offsets and boundaries, an unchanged output after a failed store,
wraparound, both mask directions, casts and order of reduction. Run
`test/lanes.ts` with the
[host memory check](https://github.com/tsoniclang/tsonic/blob/main/compilers/mojo/design/lld/08-tests.md#memory-checks)
on Mojo as well. Linux checks masked loads at the end of an allocation
with AddressSanitizer. macOS checks for leaks at exit.
`test/lanes.ts` checks bit operations, shifts, both saturation directions,
permutations, masks, repeated positions, failed writes and active offsets.
`test/access.ts` checks acknowledgement at all six calls.
`test/whole.ts` checks refusal of a floating argument to a whole-number function.
`test/run.mjs` installs an isolated JavaScript or Mojo CPU client.
`test/native/probe.rs` checks the Rust representation, arithmetic,
masking and reduction order, including arrays wider than a native block.
`test/cost.ts` computes dot products, multiply-add, shuffle of constant
positions, saturating addition and masked loads over slices.
`test/measure.ts` times the hand loops. Its `test/control.ts` imports
select the explicit bindings to `./control.mojo` and `./control.rs` in
`test/control.mojo.ts` and `test/control.rust.ts`. On JavaScript
`test/measure.js.ts` gives `./bench.js` ordinary arrays of numbers as
declared in `test/bench.d.ts`. The bridge widens inputs before the timer
starts. It reads results after the timer stops. Each hand loop receives
the same values as the Tsonic program. Validate the run length and width before entering a hand loop.
The checked loop also tests the range for each vector. The unchecked loop
advances from zero to the end in exact multiples of the vector length.
Each timed dot contributes to a sum that the program checks. Every timed
multiply-add updates the previous destination. Check all elements at the end.
Warm up once, then compare the best of fifteen times on each side.
Check every result before comparing times. The SIMD contract sets the 1.10 goal
for Mojo. On JavaScript the times are informative. Node has no native
vector instructions for this API, so the implementation takes snapshots
and uses scalar operations for portability. Keep the same checks of the
results on JavaScript and Mojo.
The kernel program of the GPU package tests both import paths and uses
a vector as a buffer element.

## Evidence from the previous native implementations

These measurements describe only the previous sources. The joint run
will check the selected operations against the same requirements.

### C# native probe

The probe in `test/native/Probe.cs` checks empty, inline and counted storage,
wraparound, comparison masks, gathers, inactive addresses, saturation and
ordered addition. It times a 65,536-element float sum against a direct
left fold over native storage. `test/native/Speed.cs` checks multiply then add, comparison
then selection, and load then store over 4096 elements against Vector128.
It runs 512 passes per timing for float32 with 4, 8 and 16 lanes and
float64 with 4 lanes. An allocation in the measured loop fails the probe.
Counters cover managed bytes on the calling thread and both native
allocation sites in the provider.

Run the native probe from the package directory with
`dotnet publish simd.csproj -c Release -p:Probe=true -o .temp/probe`
and execute `.temp/probe/simd`. The normal build includes only the provider.
The probe checks results and reports the best provider and direct times
from 15 alternating pairs after warmup. It uses the native calls with the
generated storage shapes and excludes compiler adapters.

### C# mask cost

These are provider time divided by direct Vector128 time with .NET 11
NativeAOT on Linux x64. The target is 1.10. Up to 1.50 requires a reason.

| Element and lanes | Multiply then add | Less then choose | Load then store |
| --- | ---: | ---: | ---: |
| float32 × 4 | 1.324 | 3.272 | 0.997 |
| float32 × 8 | 0.753 | 3.137 | 1.075 |
| float32 × 16 | 0.595 | 2.722 | 0.923 |
| float64 × 4 | 0.762 | 3.536 | 1.168 |

No timed loop allocated. The four-lane float32 multiply-add spills its
result to the stack and reloads it before the store. The four-lane float64
copy does the same for both 128-bit halves of the inline value.

Comparison followed by selection exceeds the limit at every width.
The direct loop keeps a full-width comparison mask in a register.
The provider must produce zero or one in each public mask byte and
accept any nonzero byte on input. It packs the comparison, tests the
bytes and expands them to select lanes. NativeAOT also copies operands,
mask bytes and the inline result through the stack.

## Rust floating-point block comparison

Retain the explicit blocks for now. On x86-64 with rustc 1.98.1 at
optimization level 3, the integer-style array::from_fn implementation
left a call to try_from_fn per operation at 16 lanes. Multiply-add made
two calls and copied temporary arrays from the stack. The explicit
version used packed multiply and add instructions inline. With
target-cpu=x86-64-v3 the explicit 16-lane float32 version still used
128-bit registers. The plain version sometimes won at other widths.

Each cell gives the median microseconds for explicit / plain over 11
alternating samples after warmup. Each sample made 64 passes over a
list containing 16,384 scalar lanes. Both implementations produced
identical results for these inputs. These are single-host observations.

| CPU | Type | Lanes | Plus | Times | Multiply-add |
|---|---|---:|---:|---:|---:|
| default | f32 | 4 | 160.2 / 140.7 | 158.9 / 155.9 | 192.4 / 561.7 |
| default | f32 | 8 | 147.5 / 141.2 | 144.7 / 143.0 | 199.4 / 603.3 |
| default | f32 | 16 | 142.0 / 362.3 | 143.6 / 364.3 | 198.4 / 825.4 |
| default | f32 | 64 | 156.0 / 151.6 | 160.0 / 151.0 | 228.4 / 198.5 |
| default | f64 | 4 | 296.4 / 277.0 | 288.7 / 280.4 | 371.2 / 572.2 |
| default | f64 | 8 | 288.7 / 273.2 | 285.8 / 282.2 | 374.5 / 580.5 |
| default | f64 | 16 | 293.9 / 597.6 | 292.2 / 594.1 | 366.9 / 1229.5 |
| default | f64 | 64 | 404.0 / 372.3 | 411.0 / 384.0 | 551.3 / 643.1 |
| v3 | f32 | 4 | 98.6 / 95.1 | 94.1 / 93.8 | 128.5 / 136.6 |
| v3 | f32 | 8 | 96.3 / 94.1 | 96.3 / 94.5 | 130.6 / 125.3 |
| v3 | f32 | 16 | 94.6 / 202.4 | 94.9 / 197.2 | 132.2 / 1128.6 |
| v3 | f32 | 64 | 95.2 / 94.0 | 95.4 / 94.4 | 136.8 / 127.1 |
| v3 | f64 | 4 | 205.7 / 201.4 | 206.1 / 208.7 | 385.1 / 313.4 |
| v3 | f64 | 8 | 292.2 / 231.1 | 280.2 / 219.6 | 352.6 / 314.5 |
| v3 | f64 | 16 | 275.8 / 1011.4 | 281.9 / 1126.9 | 348.9 / 1514.0 |
| v3 | f64 | 64 | 273.8 / 230.6 | 214.4 / 211.1 | 281.1 / 305.8 |

## Rust native boundaries

The Rust provider borrows both operands and the fallback lanes. A
complete load or store reads or writes one aligned array after the range
proof. The adapter does not repeat the slice check. The checked mask wrapper
handles the full-width case first. Only a tail needs to inspect the active
bits for an error. Inactive lanes never load. Individual intrinsic loads and
stores use the remaining width of the block as their extent proof.
