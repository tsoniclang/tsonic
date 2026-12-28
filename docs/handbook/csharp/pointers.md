---
title: "Raw pointers and allocation"
description: "Write through a pointer into a list and keep its owner alive for the whole operation."
spec: ["lld/target-access/30-memory.md", "lld/03-ownership.md"]
---

## Take an address

From the [application project](build.md), install the library and
add the native project reference.

```sh
npm install @tsonic/pointers
dotnet add reference node_modules/@tsonic/pointers/pointers.csproj
dotnet restore
```

Use a [slice](../collections/slices.md) when you want Tsonic to track
a view’s lifetime. A raw pointer carries no loan. In `src/main.ts`,
the last read of `values` keeps the list alive while the pointer is in use.

```ts {file="main.ts" target="csharp" entry="main" result="compiles"}
import { unsafe } from "lang:unsafe";
import { pointer } from "@tsonic/pointers";

export function main(): void {
    let values: int32[] = [10, 20, 30];
    const base = unsafe(() => pointer(values.slice(1)));
    const last = unsafe(() => base.offset(1));
    unsafe(() => last.write(42));
    const answer = unsafe(() => last.read());
    if (values[2] !== answer) {
        throw new Error("Unexpected value");
    }
}
```

The slice starts at the second element. The offset of one element
selects the third, so the write changes `values[2]` to 42.

```sh
npx tsonic check
npx tsonic build
dotnet build -c Release
dotnet run -c Release --no-build
```

Keep the allocation at the same address and capacity throughout.
A read needs an initialized, aligned element. A write needs exclusive
access. An empty view or an address just past the allocation cannot be
dereferenced. The `--test` option restores omitted checks on indexed
access. It cannot validate a raw pointer.

## Supply an allocator

The [shared arena example](../mojo/pointers.md#allocate-from-one-block)
also works with this target’s pointer package. Use the setup above.
The allocator owns a block of eight integers. Two lists borrow the
allocator. The first list reserves two elements and later four more.
The second reserves the last two. The arena releases the whole block
only after both lists end.

For your own `Allocator<T>`, pass the count in elements of `T`.
Return aligned, disjoint allocations that remain usable when the
allocator moves. Release each allocation once with its original address,
element count and allocator. End loans into a list before growing it.
