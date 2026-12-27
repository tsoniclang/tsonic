# @tsonic/pointers

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/pointers`

[Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use) supports `@tsonic/pointers` on Mojo, C# and Rust.
An import on JavaScript fails during package resolution.

After installing the npm package, complete the native setup for your target.

- [C#](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/csharp/libraries.md) requires `dotnet add reference node_modules/@tsonic/pointers/pointers.csproj` and `dotnet restore`.
- [Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/libraries.md) requires `cargo add --path node_modules/@tsonic/pointers` and `cargo fetch`.

## Addresses

```ts
import { pointer } from "@tsonic/pointers";

export function example(): int32 {
    let values: int32[] = [10, 20, 30];
    const first = unsafe(() => pointer(values.slice(1)));
    const last = unsafe(() => first.offset(1));
    unsafe(() => last.write(42));
    const result = unsafe(() => last.read());
    if (values[2] !== result) throw new Error("write");
    return result;
}
```

The source must be writable. Keep it live and stationary through the last
raw operation, as the check of `values[2]` does here. An offset counts
elements, may be negative and must stay in the allocation or one element
past the end. Only dereference a live, aligned element within bounds.
Read only initialized values. Write with exclusive access. The pointer
carries no loan, and even `--test` leaves these operations unchecked.

## Containers

```ts
import { Heap, AllocatedList } from "@tsonic/pointers";

export function example(): uint32 {
    const heap = new Heap<uint32>();
    let values = unsafe(() => new AllocatedList<uint32, Heap<uint32>>(heap));
    values.reserve(8);
    values.add(20);
    values.add(21);
    let tail: mut<Slice<uint32>> = values.slice(1);
    tail[0] += 1;
    const first = values.slice()[0];
    return first + (values.pop() ?? 0);
}
```

Both `AllocatedList` and `AllocatedBox` borrow their allocator until
they release their final allocation. Several owners can use the same
arena. An allocator must give disjoint, aligned blocks of the requested
number of plain elements, keep them stationary and accept each block
back once with its original count. Failure must leave earlier allocations
valid. The constructor acknowledgement covers this contract.

`slice()` reads the initialized prefix. `slice(start)` lends a writable
suffix. End either loan before changing the length or capacity. `pop()`
returns null on an empty list. Both `pop()` and `clear()` retain capacity.
Construct a box with its first value followed by the allocator. Use
`read()` and `write(value)` on the box.

See [the arena client](test/cases/shared.ts), [its allocator](test/arena.ts)
and the [design](https://github.com/tsoniclang/libs/blob/main/pointers/docs/design.md).
