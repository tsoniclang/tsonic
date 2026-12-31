# Unfilled storage

## 1. Package and conditions

Storage and addresses
defines the two constructors, the element bound and the conditions on use.
Keep the public signatures and conditions on the declarations in `src/index.ts`.
Only Plain elements are admitted. The caller must write every element before
reading, copying, exposing or relocating unwritten storage. An empty list or
fixed array is valid. A failed fill must release the allocation without
visiting unwritten elements.

## 2. Private construction

The public unfilled<T>(count) calls common:memory.listMemory<T>(count).
The public unfilledArray<T,N>() calls common:memory.arrayMemory<T,N>().
Declare only these two bindings and their native attributes in
`common/src/memory.ts`. Both execute on the calling thread, retain
nothing and invoke no callbacks. A list construction can fail. Fixed
construction has the failure contract of an ordinary fixed array.

Declare the runtime roles memory.list and memory.array respectively.
Every package can supply these facts. Require the checked closed signature,
bounds and caller conditions. Test a renamed binding and reject a weaker
condition. Package and local names carry no authority.
Use the writer's existing list and
fixed-array layouts. Determine the element representation from T and the
fixed extent from N. Pass no kind code, second copy of N or target layout
through the package API. Neither operation needs a platform request.
A missing target binding remains an explicit compiler gap.

### Target layouts

On JavaScript use Uint8Array for bytes, Float16Array for a fixed array
of half-precision values and the ordinary array otherwise. On Mojo check
the byte extent before constructing the list at the requested length.
Use the selected native fixed array with its static extent.

### C# storage

The compiler represents fixed arrays of at most 4,096 bytes as inline
values. Their default value has empty descriptor slots. Lists and
larger arrays transfer a native address and unsigned count. An empty
block has address zero. The caller adopts the result and frees it with
`NativeMemory.Free`. An unmanaged type can contain counted descriptors.
`NativeMemory.AllocZeroed` gives each descriptor an empty claim and lets
the system supply zero pages without a separate fill loop.

The writer checks the fixed extent before allocation. A failed list
allocation becomes an `InvalidOperationException` for the adapter to
translate into a catchable error. Fixed allocation has no failure
result. Exhaustion calls `Environment.FailFast`.

### Rust storage

Use a valid value of the closed element type for each initialized
slot, including aggregates. Reserve the exact dynamic extent fallibly.
Build the chosen ordinary list or fixed array without forming a reference
to an unwritten element. Never assume an arbitrary byte pattern is valid.
Keep zero-sized elements and empty storage valid. A missing safe form
returns to core with the particular closed type and required layout.

## 3. Checks

`test/run.mjs` installs this package and the separate pointers package
in temporary applications and runs the programs under `test/cases`.
Programs in `test/refused` must give the stated diagnostics. Use both
the optimized Mojo build and the
[host memory check](https://github.com/tsoniclang/tsonic/blob/main/compilers/mojo/design/lld/08-tests.md#memory-checks).
The Rust command tests install the published files and build
`test/cases/fill.ts` and `test/native/layout.ts`. Check empty lists and
arrays, fixed bytes, a list of records containing fixed arrays,
zero-sized elements and failure when the layout cannot fit. An
interrupted fill must end only the initialized prefix.
The C# test in `test/native/Probe.cs` checks descriptor slots,
fixed half precision and the extent check.

The controls under `test/cost` compare the same total with a direct
loop on each target. Compare the same 4,096-element list of
uint32 values twice, once using unfilled space and once after a resize
filled with zeroes. On JavaScript the handwritten controls are an array
with empty slots and an array filled with zeroes. Time initialization
along with the same user writes and checksum in each case. The runner
also accepts the arena comparison from the pointers package.

The JavaScript limit for both `words` and `zeroed` is 1.5 times the
handwritten loop. Tsonic wraps each addition to uint32. The handwritten
loop adds JavaScript numbers. In `zeroed`, Tsonic grows an empty list
and the handwritten program constructs a sized array.

The Mojo `unfilled` byte list limit is 1.5 times the handwritten time.
Both programs allocate 4,096 bytes once per iteration, write and sum all
bytes, release the list and repeat 512 times. Neither grows or copies it.
At `-O3` the two inner loops use the same instructions apart from register
choices. On a Ryzen 9 5900X the timing followed the placement of those
loops. Linking the same two object files a second time with a 16-byte
offset changed the Tsonic to handwritten ratio from 1.361 to 0.701.
Comparing loops at equal offsets modulo 32 gave 1.007 at offset 0 and
0.947 at offset 16. The ordinary test uses the unmodified binaries and
checks every result. Other Mojo memory pairs retain the 1.1 limit.

### C# allocation probe

`test/native/Probe.cs` compares reserving and releasing 16 MiB with
the same native allocator called directly.

Run this comparison against the selected writer operation once the
target work is complete. Preserve the direct allocator control, 15
alternating pairs after warmup and the 1.10 limit on the ratio of minima.
The old provider manifests have no role in a client installation.

The JavaScript client harness installs the selected library, common, the JavaScript
platform and the selected JavaScript backend alongside one another. For native pointer
thread transfers check SEND01 at each failed transfer of a pointer.
Keep public refusal cases and package availability checks unchanged.
