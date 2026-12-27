# Unfilled storage

| Target | Native files in `src` | Build input |
| --- | --- | --- |
| JavaScript | `index.mjs` | `package.json` |
| Mojo | `index.mojo` | `pixi.toml` |
| C# | `index.cs` | `memory.csproj` |
| Rust | `native.rs`, `index.rs` | `Cargo.toml` |

[Storage and addresses](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md)
defines the two constructors, the element bound and the conditions on use.
## Allocation and initialization

`src/index.ts` selects `listMemory` for a dynamic length and `arrayMemory`
for a fixed array. Both receive a count and a representation code.
The fixed operation also receives the static extent. The contracts in
`src/index.rules.json` require the caller to fill the storage before
reading or relocating elements, even when a provider supplies zeroes.
Each call returns fresh storage, may run on any thread and retains no
input. The adapters invoke no callbacks.

JavaScript uses `Uint8Array` for bytes (code 1), `Float16Array` for a
fixed half-precision array (code 2) and `Array` otherwise (code 0).
The other providers select storage from their type arguments. Mojo
checks the byte extent before setting an uninitialized list length.
Its fixed array has the extent in its type. The empty
`src/__init__.mojo` marks the package.

### C# storage

The compiler passes fixed arrays of at most 4,096 bytes as inline
values. Their default value has empty descriptor slots. Lists and
larger arrays transfer a native address and unsigned count. An empty
block has address zero. The caller adopts the result and frees it with
`NativeMemory.Free`. An unmanaged type can contain counted descriptors.
`NativeMemory.AllocZeroed` gives each descriptor an empty claim and lets
the system supply zero pages without a separate fill loop.

The provider checks the fixed extent before allocation. A failed list
allocation becomes an `InvalidOperationException` for the adapter to
translate into a catchable error. Fixed allocation has no failure
result. Exhaustion calls `Environment.FailFast`.

### Rust storage

The binding requires a closed Plain type that accepts zero bits and
has no release obligation. The provider checks the full array layout,
allocates zeroed storage with the global allocator and transfers the
block to `Vec` with its original length and capacity. The vector exposes
its length only after initialization. Empty lists and zero-sized
elements require no allocation. Invalid layouts and failed allocations
produce catchable errors. A fixed array checks its static extent and
returns a zero-initialized value.

## Checks

`test/run.mjs` installs this package and the separate pointers package
in temporary applications and runs the programs under `test/cases`.
Programs in `test/refused` must give the stated diagnostics. Use both
the optimized Mojo build and the
[host memory check](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/08-tests.md#memory-checks).
The native tests in `test/native/probe.rs` and `test/native/Probe.cs`
cover empty and fixed storage. The Rust test also checks zero-sized
elements and a layout that cannot fit. The C# test checks descriptor
slots, fixed half precision and the extent check.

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

Run the native probe from the package directory with
`dotnet publish memory.csproj -c Release -p:Probe=true -o .temp/probe`
and execute `.temp/probe/memory`. The normal build includes only the provider.
The probe checks results and prints provider and direct C# ticks for
15 alternating pairs after warmup. Divide the two minima. The limit is 1.10.
This measures the native entry, excluding compiler adapters.

## Rust native boundaries

The allocator supplies zeroed bytes for closed Plain elements. For
empty or zero-sized storage use a non-null aligned dangling pointer.
Construct the vector once, with the exact length and capacity of the
allocation. No intermediate reference may point at uninitialized values.
