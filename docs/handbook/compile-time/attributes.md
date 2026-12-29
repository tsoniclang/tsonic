---
title: "Attributes"
description: "Attach a compiler hint or a target attribute to the next declaration."
spec: ["lld/target-access/27-attributes.md"]
---

## Put the attribute first

Write `attr` at module level immediately before its subject. The compiler reads the
request. No call runs when the module is loaded or the function is called.

```ts {file="price.ts" call="twice(21)" gives="42"}
import { attr, inline } from "lang:attributes";

attr(inline);
export function twice(price: int32): int32 {
    return price + price;
}
```

A comment or a blank line can separate the request from its subject.
Several consecutive requests apply to that same subject. A missing
subject or an attribute in the wrong place gives an error.

## Choose a request

| Request | Meaning |
| --- | --- |
| `inline` | Ask the optimizer to inline calls. The optimizer decides. |
| `align(64)` | Request 64-byte alignment for storage on a native target. |
| `packed(1)` | Place plain fields in written order without gaps. |
| `cname("sum")` | Request an external symbol for an eligible function. |
| `deprecated("Use total")` | Give callers a message about an old declaration. |

Import these names from `lang:attributes`. A native target must be able to guarantee
the requested alignment. JavaScript accepts `inline` and `align` without
emitting instructions, writes the deprecation message in JSDoc and
refuses `cname`.

## Align a value and mark an old name

Here each reading needs 64-byte alignment on a native target. The
deprecation message tells callers which function to use instead.

```ts {file="reading.ts" call="read(42)" gives="42"}
import { attr, align, deprecated } from "lang:attributes";

attr(align(64));
class Reading {
    value: int32;
    constructor(value: int32) { this.value = value; }
}

export function read(value: int32): int32 {
    const reading = new Reading(value);
    return reading.value;
}

attr(deprecated("Use read"));
export function oldRead(value: int32): int32 {
    return read(value);
}
```

## Keep fields together

`packed(n)` caps field alignment at `n` bytes. With `packed(1)` the
length follows the tag immediately. Read a misaligned field by value.
Borrowing the field requires proof that it is aligned.

```ts {file="header.ts" call="size()" gives="512"}
import { attr, packed } from "lang:attributes";
import { Plain } from "lang:capabilities";

attr(packed(1));
class Header implements Plain {
    tag: uint8;
    length: uint32;

    constructor(tag: uint8, length: uint32) {
        this.tag = tag;
        this.length = length;
    }
}

export function size(): uint32 {
    const header = new Header(1, 512);
    return header.length;
}
```

## Export a symbol on Mojo

Use a unique C identifier. The function must have a single signature
and no type parameters.

```ts {file="echo.ts" target="mojo" result="compiles"}
import { attr, cname } from "lang:attributes";

attr(cname("tsonic_echo"));
export function echo(value: int32): int32 {
    return value;
}
```

For [C#](../csharp/limits.md#use-memory-and-attributes), select a
synchronous, nonfailing function with a C-compatible signature and
publish a Native AOT shared library. For
[Rust](../rust/limits.md#use-native-storage-and-attributes), `cname`
sets the exported symbol and selects the C calling convention.
Use scalar parameters and a scalar or void result for this example.
On macOS, pass `-Xlinker -export_dynamic` to `mojo build` if a plug-in
looks up a C symbol by name in an executable, because the linker can
discard symbols that no linked code references.

## Correct an attribute

| Code | Correction |
| --- | --- |
| `ATTR01` | Move the request before the declaration it describes. |
| `ATTR02` | Supply a marker allowed on the subject or named member. |
| `ATTR03` | Check the constant arguments and the spelling and uniqueness of a C symbol. |

A request after the last function has no subject.

```ts {file="last.ts" refused="ATTR01"}
import { attr, inline } from "lang:attributes";

export function run(): int32 { return 6; }
attr(inline);
```

```errors
attr(inline);
^ ATTR01 Place attr immediately before a declaration that can take this attribute.
```

An empty request supplies no marker. Write `attr(inline);` to request
inlining, or omit the request.

```ts {file="empty.ts" refused="ATTR02"}
import { attr } from "lang:attributes";

attr();
export function run(): int32 { return 6; }
```

```errors
attr();
^ ATTR02 Choose a marker and destination allowed here. Check the member or parameter name and any earlier requests. Supply at least one attribute to attr
```

An alignment in bytes must be a positive power of two. Use 32 for
the smallest such alignment of at least 24 bytes.

```ts {file="point.ts" refused="ATTR03"}
import { attr, align } from "lang:attributes";

attr(align(24));
class Point {
    x: int32;
    constructor(x: int32) { this.x = x; }
}
export function run(): int32 { return 6; }
```

```errors
attr(align(24));
           ^ ATTR03 Supply constant arguments that match one attribute signature and a unique name for a C symbol.
```

## Name a member

Import a library attribute from its target library. The last argument
can be an object whose keys name explicit class members, record fields
or function parameters. Use `constructor` for a constructor. A key can
select one marker or a nonempty array of markers.
Here the table and column names are independent of the source names.

```ts sketch
import { attr } from "lang:attributes";
import {
    Table, Column
} from "System.ComponentModel.DataAnnotations.Schema";

attr(Table("users"), { name: Column("user_name") });
export class User {
    name: string;
    constructor(name: string) { this.name = name; }
}
```

The example requires the C# library. Keep it in a target-specific source.
A class body has no place for an `attr` statement. Put the member names
in the object above the class. No current target provides a loop marker.

Use `@reference`, `@drop` and `@finish` for the three language annotations.
An attribute cannot change ownership or cleanup.
