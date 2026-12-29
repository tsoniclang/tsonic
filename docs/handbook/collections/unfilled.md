---
title: "Unfilled lists and arrays"
description: "Allocate a known number of plain elements and write them before the first read."
spec: ["lld/target-access/30-memory.md"]
---

## Fill every element

Install `@tsonic/memory` with npm on all four targets. On C# and Rust
also add the native dependency from the installed package.

| Target | After `npm install @tsonic/memory` |
| --- | --- |
| JavaScript and Mojo | Import `unfilled` or `unfilledArray` directly. |
| [C#](../csharp/libraries.md) | `dotnet add reference node_modules/@tsonic/memory/memory.csproj`, then `dotnet restore` |
| [Rust](../rust/libraries.md) | `cargo add --path node_modules/@tsonic/memory`, then `cargo fetch` |

Use unfilled storage when you will write every element and have no use
for an initial value.

```ts {file="bytes.ts" call="last()" gives="255"}
import { unsafe } from "lang:unsafe";
import { unfilled } from "@tsonic/memory";

export function last(): uint8 {
    let page = unsafe(() => unfilled<uint8>(256));
    for (let i: uint32 = 0; i < page.len(); i += 1) {
        page[i] = uint8(i);
    }
    return page[255];
}
```

The count is available immediately. An element has no promised initial
value, even on a platform that clears storage. Write it in full before
reading or copying it. Finish filling the list before passing it to
another operation or growing it in a way that might copy the old block.

## Choose a fixed length

```ts {file="pair.ts" call="answer()" gives="42"}
import { unsafe } from "lang:unsafe";
import { unfilledArray } from "@tsonic/memory";

export function answer(): int32 {
    let pair = unsafe(() => unfilledArray<int32, 2>());
    pair[0] = 20;
    pair[1] = 22;
    return pair[0] + pair[1];
}
```

Both operations require `Plain`. If filling throws, normal cleanup releases
the storage. Unwritten elements need no cleanup. For elements that own
resources, start with an empty [list](lists.md), reserve space and add
one initialized value at a time.
