---
title: "Choosing a native form"
description: "Use the target's own operation, request an attribute or write a native file when the ordinary generated form is not the one you need."
spec: ["LANGUAGE.md", "BOUNDARIES.md"]
---

## Start with the Tsonic form

The compiler already writes the usual form of each target. For example,
a `mut<int32>` parameter is a `ref int` in C# and a `&mut i32` in Rust.
Look at the [generated code](../reference/generated-code.md) first. You can
force a `ref` in C# with nothing more than a `mut` parameter.

```ts {file="counter.ts" call="count()" gives="2"}
function next(n: mut<int32>): void { n += 1; }

export function count(): int32 {
    let n: int32 = 0;
    next(n);
    next(n);
    return n;
}
```

If you need something else, take the first row that fits.

| What you need | Use |
| --- | --- |
| Inlining, an alignment, fields without gaps, a symbol name or a deprecation message | An [attribute](../compile-time/attributes.md) on the declaration |
| An operation that the platform's own library has | An [import from the platform](packages.md) in a file for that target |
| A different body on one target, written in Tsonic | A [file for one target](targets.md) |
| A type or syntax that only the target language has | A [native file](native-files.md) |

## Import an operation of the platform

A file for one target can import from the libraries of that target. This
file is used for C# only.

```ts sketch
import { BitOperations } from "System.Numerics";

export function ones(n: uint32): int32 {
    return BitOperations.PopCount(n);
}
```

The other targets have their own file with the same exported signature.
The compiler reads types from the platform. It cannot read promises about
threads and safety there, so some calls need [`unsafe`](unsafe.md).

## Write the native form yourself

Put the code in a native file if its form matters and Tsonic has no way to
write it. For C# this is a `.cs` file, for Rust a `.rs` file, for Mojo a
`.mojo` file and for JavaScript an ES module. The caller sees an ordinary
Tsonic function. [Writing a native file](native-files.md) shows all four.

A native file is outside the checks of the Tsonic compiler. State in its
declaration what the function needs, keeps and changes. Test it on its
target, and compare its speed with the ordinary form before you keep it.
