# 30. Storage and addresses

[Design index](../README.md) · [Declarations and conditions](../14-descriptions.md) · [Lists](../17-arrays.md) · [Index checks](28-access.md)

See [target coverage](../../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. Two libraries

Use ordinary package resolution, type arguments and [conditions](../14-descriptions.md).
The shared compiler has no list of memory operation names.
Both libraries constrain the element type to `Plain`. This rules out
an element that needs release, a loan, a reference to an object and a
value with an invalid tag. The capability grants no implicit copy.
For other elements reserve space and add each initialized value.

| Package | Responsibility |
| --- | --- |
| `@tsonic/memory` | A list or fixed array without a promised initial value |
| `@tsonic/pointers` | Raw addresses and containers with a caller-supplied allocator |

On JavaScript, importing `@tsonic/pointers` fails at the import. The
ordinary package finding names the installed package and the target.
There is no simulated heap or numeric substitute for an address.

## 2. Unfilled storage

```ts
import { unfilled, unfilledArray } from "@tsonic/memory";

let page = unsafe(() => unfilled<uint8>(4096));
let pair = unsafe(() => unfilledArray<int32, 2>());
for (let i: uint32 = 0; i < page.count; i += 1) page[i] = uint8(i % 256);
pair[0] = 20;
pair[1] = 22;
```

`unfilled<T>(count: uint32)` gives `T[]` with that count.
`unfilledArray<T, N>()` gives `T[N]` for `N extends comptime<uint32>`.
Zero is valid. The caller must write each element in full before reading
or copying it, exposing it to another operation or changing storage in
a way that reads the unwritten elements. Reading the count and writing
individual elements are valid immediately. If filling fails, release the
storage as usual. There is no cleanup to run on an unwritten element.

The private adapter receives the count and the representation selected
from the actual element type. On JavaScript use the ordinary array
representation, including `Uint8Array` for bytes and `Float16Array` for
a fixed array of `float16`. A platform may initialize the memory.
The caller cannot rely on any such initialization. On Mojo create a list
with uninitialized length or an uninitialized fixed array of the native
element type and extent.

## 3. Raw addresses

A target that takes a raw address into movable storage must protect the entire interval of use, including intervening allocations and calls. Retaining an owner without stabilizing its address is insufficient. Do not widen an acknowledgement to bypass this rule.

```ts
import { pointer } from "@tsonic/pointers";

let values: int32[] = [10, 20, 30];
const base = unsafe(() => pointer(values.slice(1)));
const last = unsafe(() => base.offset(1));
unsafe(() => last.write(42));
const answer = unsafe(() => last.read());
if (values[2] !== answer) throw new Error("write");
```

The `pointer.address` role takes a read `Slice<T>` or a writable
`mut<Slice<T>>` and returns the first address of that actual view.
Keep the writable declaration. Use a distinct source name such as
`readAddress<T extends Plain>(source: Slice<T>): Pointer<T>` for the
read form. Neither form takes ownership. Both require `unsafe`.
For example, `unsafe(() => readAddress<uint8>(data.slice(1)))`
addresses the first element of the suffix. Never copy the elements
or acquire exclusive access to implement a read address.

The author must keep the source live and stationary, respect bounds,
alignment and access through the last use and prevent retention beyond
the permitted lifetime. A read address must never be used to write,
even through a cast, another view or a descriptor passed on to a native
operation. Creating a pointer adds no right to edit storage. The returned
`Pointer<T>` is an implicitly copyable address. It has no owner,
loan, right of access, conversion from an integer or authority to
cross threads. The callee keeps no Tsonic loan. A change of element type does
not access the allocation. Displacement, reads and writes each require
their own acknowledgement in `unsafe`.

| Operation | Obligation |
| --- | --- |
| `cast<U extends Plain>(): Pointer<U>` | Preserve the address. No condition on access applies until an operation uses the result. |
| `offset(delta: int64)` | Count elements of T. Stay in the allocation or one element past it. The signed displacement must fit the target address calculation. |
| `read(): T` | Read a complete initialized element at a live, aligned address with no conflicting access. |
| `write(value: T): void` | Hold exclusive access to the addressed element. Write the entire value. |

The last two operations transfer the plain representation, including
an array or plain class. Never dereference an empty or one-past address.
An offset carries no length. Raw reads and writes are unchecked even
with `--test`. The separate rule for [one index](28-access.md) concerns
a container or slice with bounds.

For example, `const bytes = base.cast<uint8>();` changes the unit of
subsequent offsets. It reads and writes no storage and copies no element.
The address keeps its provenance and all restrictions on access. It
gains no lifetime, bounds, alignment, initialization or write permission.
A conversion back preserves the original address. Preserve a null address
as null. For a nullable value narrow before calling the method, as in
`p === null ? null : p.cast<uint8>()`. At each use the author must
establish the available byte range, alignment and valid representation
for the type actually accessed. Use the original type and count to free
an allocation.

**C# raw storage.** Keep address conversion, comparison and identity safe.
Prefer a checked span for a proven range. Only selected raw allocation,
release, offset, read, write, prefix copy and the extraction below may
require generated unsafe C# for storage access. Enable unsafe compilation only for a project
requiring such a site. Require the target's checked emission pattern at
each site and reject handwritten unsafe code. Prove the concrete Plain
layout and unmanaged representation. Check size and displacement arithmetic,
keep the empty sentinel, and never retain an address into movable storage.
Test rejected changes to the emitted pattern and absence of unsafe output
for an unused operation or a cast alone.

For a selected `pointer.address` into managed storage, preserve the exact
view and byte displacement through casts and offsets. When a physical
address is needed, pin the view for that use. The only additional unsafe
primitive in the isolated generated unit is
`public static nint Address(global::System.Buffers.MemoryHandle pin) => (nint)pin.Pointer;`.
The platform exposes that address as a pointer. Keep all operands pinned
together for the whole operation, including a comparison, copy or native
call. Release every acquired pin on every exit, even if a later pin failed.
No numerical address survives its pin. Do not copy storage or change
access. Check empty and offset views, movement between uses, exceptional
exits and absence of the primitive when unused.

Keep the source live, stationary and at its original capacity. Because
the address carries no loan, the compiler can release or move the owner
after its last visible use. The example reads `values[2]` after the last
pointer operation for this reason. A source that the target only
materializes for the duration of a call cannot supply a lasting address.
Use a slice for a checked view with a tracked origin.

## 4. Allocators

```ts
export interface Allocator<T extends Plain> {
    allocate(count: uint32): Pointer<T>;
    release(first: Pointer<T>, count: uint32): void;
}
```

Counts measure elements. Each positive allocation either throws or
gives exclusive, correctly aligned storage for at least that many T.
The block must stay at the same address even if its allocator moves.
Live positive allocations do not overlap. A zero allocation may give
a sentinel. The condition on `release` requires the original allocator,
first address and count, with no future access through that allocation.
A call through the interface or a bound must acknowledge it. A heap
implementation needs this condition on its own method. An arena that
ignores release can supply the method without any condition. The
rules for suppliers and calls belong to [part 14](../14-descriptions.md).

`Heap<T>` is the system heap. `AllocatedList<T, A>` and
`AllocatedBox<T, A>` take a reading loan of `A extends Allocator<T>`
at construction. Their `borrow<A, allocator>` fields keep that loan
through the last release. Several containers can use one allocator.
Acknowledge that it meets this contract, including its release behavior. A failed allocation cannot invalidate an existing
block. Releasing a valid block must work once. No user code runs
between a successful allocation and installing the block. Only the
two owning containers store a loan of an allocator. Ordinary lists and classes
keep their usual representation.

The list starts empty. `reserve(n)` grows to at least n. `add(value)`
grows geometrically as needed. Check the element count before growing.
Copy only the initialized prefix into new space. Adopt the new block
and release the old allocation with its original capacity. A loan from
`slice()` covers exactly the initialized prefix and comes from the
owner. The overload `slice(start)` takes a mutable receiver and lends
the writable suffix. Check `start <= count()` before forming it. Both
views prevent growth or destruction while in use. `pop()` returns the
last element or null. `clear()` empties the list. Both retain capacity.
The box owns
one initialized element including a value of a plain class. Its
`read` and `write` operate on that element. Each owner releases its
final allocation once before ending the loan. No closure or per-block
dispatch table is required.

An arena can put its position behind a `Pointer<uint32>` in the same block
as the elements. The arena author establishes that updates never overlap.
A raw pointer prevents sending the arena or sharing it across threads.
The client and the direct comparison interleave two lists in one arena.

## 5. Files and checks

In each package `src/index.ts` owns the public operations and
`src/index.rules.json` their conditions. `src/index.mojo` owns the
native representations and operations. The unfilled package also has
`src/index.mjs`. Package settings and dependencies are in `tsonic.json`,
`package.json` and `pixi.toml`. No operation can run in required
compile-time evaluation or as a device operation.

Build installed clients on each target with a provider. Check zero and ordinary
lengths, byte and half-precision storage, fixed arrays and plain classes,
a partial fill that throws, refusal of an element with cleanup and
missing acknowledgements. For raw addresses check a cast and back, null preservation,
refusal of a non-Plain destination, unsafe access after a cast, offsets in both directions,
the owner's use after the final access, capacity, growth, preservation
on allocation failure, a nested plain value and exact releases under
the address checker. Test both access modes on a nonzero offset. Reject
a read-only source at the writable declaration, an owned slice parameter
and a missing acknowledgement on either declaration. Never run an
invalid raw access. Compare filling and reading with the same loop
written by hand, and an arena with a direct Mojo arena.
