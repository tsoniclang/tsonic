# Processor and device vectors

| Target | Native files in `src` | Build input |
| --- | --- | --- |
| JavaScript | `vector.mjs`, `whole.mjs` | `package.json` |
| Mojo | `vector.mojo`, `whole.mojo` | Mojo toolchain |
| C# | `vector.cs`, `whole.cs` | `simd.csproj` |
| Rust | `native.rs`, `vector.rs`, `whole.rs` | `Cargo.toml` |

[Part 29](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md)
defines the shared vector contract. The ordinary package `@tsonic/simd`
exports `Vector`, `Mask` and the nine whole-number functions of part 29. The `gpu:core` re-export resolves to these
same identities. Both packages import `numeric_type` from
`tsonic_runtime.number` to select a Mojo DType. CPU programs require
neither a device nor a second Tsonic package.

| Files | Owner | Imports within the package |
| --- | --- | --- |
| `index.ts` | Public names | vector, whole |
| `whole.ts`, `whole.rules.json`, `whole.mojo`, `whole.mjs`, `whole.cs`, `whole.rs` | Whole-number bitwise operations, shifts and saturation | vector |
| `vector.ts`, `vector.rules.json`, `vector.mojo`, `vector.mjs`, `vector.cs`, `vector.rs` | Vector, Mask, lane storage and arithmetic | none |

`src/__init__.mojo` makes this a Mojo package. `tsonic.json` and
`package.json` list the modules, four targets and shipped files.
The ordinary library limits apply. Keep every file at most 600 lines,
functions at most 60 lines, up to five inputs excluding the receiver
and 20 names per folder after grouping companions.

## Storage and operations

The private `Packed<T, N>` stores a snapshot of N numeric values. The
count is a static uint32 and the alignment is that of T. In Mojo an
array of N adjacent elements supports vector operations on blocks whose
length is a power of two. For an odd tail the scalar operations reach
only the remaining elements. A comparison produces zero or one in each
byte of the mask. Any nonzero input byte selects the receiver. Mask
storage has the same shape as the other byte vectors. For both types,
`get` checks the index in Tsonic. It reads one valid element with
`Packed.lane`, reserving an ordinary array access for the failure path.

The JavaScript side receives a numeric code for the lane type. Typed
arrays keep the widths. Use `Math.imul` for 32-bit integer products.
For bfloat16 the input to a typed array already has its exact value
and the Tsonic scalar operations perform each rounding. For multiply-add,
Mojo may fuse the two operations. JavaScript first rounds at the lane
width for multiplication, then again for addition.

The shared source owns integer division, conversions and the order of
the reductions. `Packed.ordered` accumulates a short vector in lane
order in registers on Mojo. Larger vectors use the same left fold.
JavaScript rounds after every addition with one element of the typed
array. The bfloat16 fold remains in the shared source.
Each conversion follows a closed branch for the destination type, then
`typedLane` returns the converted scalar unchanged. Dot multiplies the
lanes before adding in increasing order, starting at zero. Min and max
start at the first value, keeping the earliest equal value and a NaN
once encountered. Empty input fails at the read of lane zero.

`lanes()` takes an independent snapshot of the vector. Use one snapshot
per input to each whole-number operation. Saturation compares the wrapped
result with the first input. Adding a positive value or subtracting a
negative value cannot make a result smaller unless it has wrapped. The
opposite applies for a negative change. Clamp at the affected endpoint.
An unsigned lane has zero for its minimum. For addition, Mojo uses
the signed or unsigned saturating addition intrinsic. Its packed operations
also implement AND and the left shift. JavaScript uses the same lane width
and clamps the exact sum, using BigInt for 64-bit lanes. The mask queries count nonzero
bytes. For a shuffle read the constant positions in order, checking the
array subscript in the selected vector.

## Rust lanes

The Rust crate root links `vector.rs` and `whole.rs`. The constructor
borrows its fixed array and copies its numeric lanes. `Packed` is a transparent
array with scalar alignment. Complete blocks use std::arch SSE2 on
x86-64 or NEON on AArch64 for float32 and float64. Scalar tails use
the same operators. Multiply-add rounds each operation separately.
The reduction folds from zero in index order, wrapping at integer
lane width. Short floats use the runtime scalar types. The whole
operations use integer AND, wrapping shift and saturating addition.
Inactive mask lanes never form an address into the source.

## Access

`load` and `store` check the complete range before entering the two
native primitives. Reject a start past the end before subtracting.
The width must fit in the difference. A rejected write leaves every
element intact. An empty range at the end takes no address.
`loadAt` and `storeAt` require the caller to prove the range at the
call, including in test mode. Both pairs address an element relative
to the start of the slice. The mutable slice changes in place. Storage
never escapes or crosses a thread boundary. These four host operations
take no device position. Kernel programs use buffers of vectors.

Before a gather or scatter check every index against the slice count.
The private `within` uses a block maximum where possible. The empty
list of positions fits any count. Use the same test for a permutation.
The checked `maskedLoad` calls `masked` only after validation. Mojo
uses the mask to load each block with its fallback and skips blocks
without active lanes before forming an address.
Before a masked load or store check only the active offsets. An inactive
lane takes its fallback or leaves the destination unchanged. The At forms
acknowledge the caller's obligation to prove all active positions in range
and access each selected element with a single unsafe subscript, except for
the native gather. The native gather reads the supplied
positions without another check. For a single-vector shuffle, check positions
in Tsonic and unroll small permutations on Mojo so that constant positions
are visible when choosing the instruction. Repeated
scatter indices observe the last write in lane order.

## C# CPU vectors

The provider in `simd.csproj` uses the fixed-array convention of C# design
part 10. Every fixed input and result has its own storage type argument,
in order, after the ordinary type arguments. An array of at most 4096
physical bytes crosses by value. Zero lanes use the empty marker.
A larger array crosses as an address and count. Inputs are borrowed and
the caller owns returned blocks. The limit applies separately to values,
indices and masks. Slices always pass an address and count.

Packed stores the inline value directly. A wider Packed copies a borrowed
block into immutable storage with an eight-byte claim count before the
elements. Copy adds a claim, Take transfers it, Set replaces it and End
releases it. Only the last claim frees the block.

Supported 16-, 32- and 64-byte arithmetic uses the corresponding .NET vector.
Comparisons return one byte per lane, either zero or one. Selection accepts
any nonzero byte. For four, eight and sixteen 32-bit lanes and four 64-bit
lanes the provider packs and expands these masks with vector instructions.
For other widths and supported types, Vector128 handles complete blocks.
Scalar operations handle the tail without reading beyond the input.
Multiply-add performs two operations. Ordered addition starts at typed zero and visits each element
in index order, wrapping at the integer width or rounding at each floating
step. Half uses System.Half. The shared source performs bfloat16 arithmetic.
Comparisons widen its bits exactly. A masked load computes a source address
only for a selected position. The shared code checks the active range.
Whole-number saturation uses AddSaturate and a widened Int128 scalar tail.

## Checks

`test/values.ts` checks all twelve kinds, widths across native blocks,
slice offsets and boundaries, an unchanged output after a failed store,
wraparound, both mask directions, casts and order of reduction. Run
`test/lanes.ts` with the
[host memory check](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/08-tests.md#memory-checks)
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
`test/control.ts` declares the timer, reporting and the comparison functions
of `test/control.mjs`, `test/control.mojo` and `test/control.rs`. Their calls
have the contracts
in `test/control.rules.json`. Each receives the same inputs as the Tsonic
program. Validate the run length and width before entering a hand loop.
The checked loop also tests the range for each vector. The unchecked loop
advances from zero to the end in exact multiples of the vector length.
Each timed dot contributes to a sum that the program checks. Every timed
multiply-add updates the previous destination. Check all elements at the end.
Warm up once, then compare the best of fifteen times on each side.
Check every result before comparing times. Part 29 sets the 1.10 goal
for Mojo. On JavaScript the times are informative. Node has no native
vector instructions for this API, so the implementation takes snapshots
and uses scalar operations for portability. Keep the same checks of the
results on JavaScript and Mojo.
The kernel program of the GPU package tests both import paths and uses
a vector as a buffer element.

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
