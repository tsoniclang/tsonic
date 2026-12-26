---
title: "Attributes"
description: "Attach a compiler hint or a target attribute to the next declaration."
spec: ["lld/target-access/27-attributes.md"]
---

## Put the attribute first

Write `attr` immediately before its subject. The compiler reads the
request. No call runs when the module is loaded or the function is called.

```ts {file="price.ts" call="twice(21)" gives="42"}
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
| `cname("sum")` | Request an external symbol for an eligible function. |
| `deprecated("Use total")` | Give callers a message about an old declaration. |

These names need no import. A native target must be able to guarantee
the requested alignment. JavaScript accepts `inline` and `align` without
emitting instructions, writes the deprecation message in JSDoc and
refuses `cname`.

## Name a member

Import a library attribute from its target library. The last argument
can be an object whose keys name class members or function parameters.
Here the table and column names are independent of the source names.

```ts sketch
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
in the object above the class. A loop can carry only an attribute that
the selected target offers for loops.

Use `@reference`, `@drop` and `@finish` for the three language annotations.
An attribute cannot change ownership or cleanup.
