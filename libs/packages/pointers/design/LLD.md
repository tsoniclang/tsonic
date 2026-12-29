# Plain addresses and allocation

[Storage and addresses](../../memory/design/LLD.md)
defines the contracts, including the owner's last visible use.
The three native providers expose addresses. JavaScript cannot
represent the required address and lifetime contract.

## 1. Owners and calls

`src/index.ts` exposes Pointer, Allocator, Heap, AllocatedList and AllocatedBox.
The public `pointer` function calls `address` under the caller condition
on its declaration in `src/index.ts`. Export the allocator and containers from
`common/src/pointers.ts`, where their bodies call the selected machine
operations directly. Keep the conditions on release and construction
beside those bodies. The address provider owns the method conditions. The list and box each
borrow the allocator for reading. Neither exposes a raw address. The constructor
acknowledgement covers the allocator's future behavior, including its
promise to release a valid block without throwing. A list reserves first,
transfers only initialized values, installs the block and returns the old
one with its original count. A failed allocation leaves the owner intact.

## 2. Address and range

Use the selected platform's one opaque `Pointer<T extends Plain>`.
It has identity, implements Copy and permits neither
sending nor sharing across threads. Never expose a representation field
or an integer constructor. The package exports that same type.

The only operations that need the compiler's slice layout are the private
bindings in `common/src/pointers.ts`. Use runtime roles
`pointer.address`, `pointer.view` and `pointer.edit`. Require the
exact closed modes, results, origins and conditions in
the native attributes on those declarations. Any package can use the same checked roles.
No public spelling selects a binding.

* `address(source)` takes a mutable slice, leaves it unchanged and
  returns its first address. The slice loan ends at the call. The public
  `pointer` condition keeps the source live and stationary through the
  last raw access. The target must preserve address stability over that
  entire interval. A temporary copy or a pin only during the call fails
  this requirement.
* `view(first, count)` returns a read loan of the initialized prefix.
* `edit(first, start, count)` takes the address field mutably without
  overwriting it and returns an exclusive loan of the selected range.
  Both loans originate at the field. The list has already checked the
  start and computed the remaining count before calling edit.

## 3. Machine operations

The six typed operations of `platform:pointers` have independent
contracts in `common/contracts/pointers.json`. Only common imports the
platform. Use the same address type for a caller's allocator, the heap,
the three bindings above and all six operations. No program address
crosses the Rust service.

| Operation | Responsibility |
| --- | --- |
| `offset` | Keep provenance and displace by a representable number of elements within the allocation or one past it. |
| `read` | Transfer one complete aligned, initialized element. |
| `write` | Read the complete input before replacing the element, including when they coincide. |
| `heapAllocate` | Check the byte size and allocate aligned storage, using a sentinel when no bytes are needed. |
| `freeBlock` | Return a block to the heap with its original layout, skipping a sentinel. |
| `copyPrefix` | Copy initialized elements between nonoverlapping blocks. |

Only allocation may fail. No operation calls user code or keeps a loan
of its argument. The receiver conditions for offset, read and write
apply even with test checks enabled. Empty and one-past addresses
cannot be dereferenced.

The no-argument `slice()` reads. The mutable overload takes a start, with
zero for the full view. `pop()` reads one element and reduces the count,
or returns null for an empty list. `clear()` sets the count to zero.
Neither returns storage to the allocator. An empty owner holds a dangling
sentinel until its first reservation. No heap allocation occurs for zero.

Any thread may use the heap. A pointer cannot cross threads. Its
caller must maintain a live allocation and exclusive access for writes.
A slice borrows from its owner and cannot outlive it. Mojo checks the
requested size before allocation. The C# and Rust providers also report
allocation failure through the caller's error path.

## 4. Rust

`Pointer` is transparent over a raw
mutable pointer. It keeps the provenance of the original range. It
implements neither Send nor Sync. Read inputs borrow the pointer wrapper,
including receivers, release and prefix transfer. A write copies one Plain
element from its read input. Both view and edit borrow the pointer
field for the lifetime of their slice. The caller proves that the
selected elements are initialized and remain accessible for that loan.
The compiler checks Plain and the 16-byte alignment ceiling. The heap
uses the ordinary array layout for allocation and release. Zero-sized
blocks use an aligned dangling pointer and need no release. An invalid
layout or a null allocation produces a catchable failure.

## 5. C# addresses

Use the generated unmanaged
element type. The compiler enforces at most 16-byte alignment. NativeMemory
supplies that alignment on supported 64-bit hosts. A zero count has a null
base. The heap checks the byte extent and translates allocation failure to
InvalidOperationException for the adapter. It leaves the old block live.
Flat blocks use uninitialized storage and disjoint native prefix copies.

For descriptors the compiler supplies both physical copy and end functions.
Storage starts zeroed. Reading duplicates a claim. Writing duplicates the
incoming claim before releasing the old one. Growth copies only initialized
elements. Freeing visits the entire capacity in reverse, including any stale
claims after a pop. Offset preserves the two operations. A view or edit
returns an address and count without taking ownership.

## 6. Checks

`../memory/test/run.mjs` builds installed clients from `test/cases` and
`test/refused`. Apply the
[host memory check](https://github.com/tsoniclang/tsonic/blob/main/compilers/mojo/design/lld/08-tests.md#memory-checks)
and check refusal at import on JavaScript. A client allocator
tracks every allocation and release, and
two lists share a bounded arena. It keeps the current count in the first
word and updates that word through a pointer. No call overlaps another,
and the pointer prevents sharing the arena across threads. One failed
growth must leave the initialized prefix and current count unchanged. The comparison
under `test/cost` uses an arena with direct Mojo, C# and Rust controls.

The Rust command tests install the published files and build
`test/cases/raw.ts`, `test/cases/owned.ts` and `test/native/layout.ts`.
Check signed offsets within a live suffix, aligned empty storage,
zero-sized elements, failed layout with an earlier block still live,
prefix transfer on growth, editing a borrowed suffix and release
using the original allocation count.
The C# probe in `test/native/Probe.cs` checks alignment, borrowed offsets, empty
storage, replacement, prefix transfer and release accounting. It compares
copying 65,536 unsigned words with a direct NativeMemory.Copy.

Run those cases against the generated suppliers. The C# control
compares 15 alternating pairs after warmup. Divide the two minima.
The limit is 1.10. This measures the native entry, excluding compiler
adapters. Check that address, view and edit retain the original range,
including empty suffixes and intervening allocations. Accept a renamed
binding with the same role. Reject an incorrect role, a weakened caller
condition and any loss of the allocator loan.

## 7. Rust native boundaries

Computing an address preserves provenance without granting access.
The Tsonic displacement rule stays in force. Only raw reads, writes,
allocation, release and converting a caller-proved range to a borrowed
slice require unsafe Rust. A write first reads the value, because the
source can be the element that it replaces.

## 8. Mapped addresses and register access

The caller owns the device or driver, the mapping and its permissions.
The pointers library can turn a supplied virtual address into a typed
pointer. It can also lend access to a bounded region of that mapping.
Neither operation establishes a mapping, changes page permissions or
unmaps memory. Use the word operations in the [common design](../../../common/design/LLD.md#volatile-words-and-thread-fences)
only for devices that accept native byte order and those access widths.

### Address construction

Expose `pointerAt<T extends Plain>(address: uint64): Pointer<T>` once
through common and re-export it from `@tsonic/pointers`. It has a caller
condition. The address must designate live stationary mapped storage
suitable for T, naturally aligned and accessible as intended. The caller
must have the right to recover that address and keep the mapping valid
through the final use of every derived pointer. Preserve narrower rights
such as read-only access. Never turn an arbitrary integer into permission.

Reject zero before calling any provider. On the supported 64-bit hosts,
bind one ordinary imported conversion per platform. Return a raw byte
pointer and use its existing `cast<T>()` to set the element type. Neither
step reads or writes the pointee. No provider needs T's representation.

| Provider | Conversion |
| --- | --- |
| Rust | `std::ptr::with_exposed_provenance_mut::<u8>(address as usize)`. Honor the provenance requirement for an exposed Rust allocation or a permitted external address. |
| C# | Convert `ulong` to `nuint` and then to `byte*`. Bind the imported class's public static operation. |
| Mojo 1.3 | Construct `Pointer[UInt8, MutUntrackedOrigin](unsafe_from_address=Int(address))` after the zero check. |
| JavaScript | No raw address provider. |

### One bounded view

A `MappedRegion` in common holds the original virtual `address: uint64`
and `byteLength: uint64`. It implements `ThreadBound` because the two
numbers alone do not establish permission for another thread to access
the device. The constructor requires a live stationary mapping that
permits address recovery throughout all derived uses. The caller holds
the resource. The region neither pins managed storage nor releases the
mapping. Refuse zero and, for a nonempty range, reject
`byteLength - 1 > uint64.max - address`. A last byte at the maximum
address is valid. The exclusive end need never be formed.

Use two private platform functions with a Plain type argument and
uint64 result. Bind each to an ordinary import. The compiler already
selects the closed element type. Never export these helpers from common
or the pointers package.

| Provider | Size in bytes | Natural alignment in bytes |
| --- | --- | --- |
| Rust | `std::mem::size_of::<T>()` | `std::mem::align_of::<T>()` |
| Mojo 1.3 | `std.sys.size_of[T]()` | `std.sys.align_of[T]()` |
| .NET 11 | `Unsafe.SizeOf<T>()` | Size of a sequential struct containing a byte followed by T, minus `Unsafe.SizeOf<T>()`. The difference includes the leading byte and padding before T. |

For `at<T extends Plain>(offset: uint64): Pointer<T>`, first reject
`offset > byteLength`. Reject `size > byteLength - offset`. A nonempty
T may end at the last byte but cannot start one past it. Use checked
addition for `address + offset`, including for zero-sized types. Require
the sum to be divisible by the natural alignment of T. For example, a
base two bytes past an aligned word plus two more bytes can be aligned.
An offset divisible by four alone proves nothing. Throw before forming
an invalid pointer. After all checks call `pointerAt<T>` on the sum.
The caller must still meet the condition of each access.

Use the register handbook program with a byte list and a Rust file
exposing its address. Keep the list stationary through the last use.
Never return the address of a managed view from a call that only pins
it for the call. Cover zero, the last valid word, a short tail, a
one-past offset, an offset near the uint64 limit and both cases of
alignment with a displaced base. Check device code only with a real
mapping owner.
