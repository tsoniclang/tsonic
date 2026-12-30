---
title: "Collections of your own"
description: "Give a class a key for reading and changing an element with brackets."
spec: ["LANGUAGE.md", "RESOURCES.md"]
---

## Read and change an element

Import `operators` from `lang:arithmetic`. Define `[operators.index]`
to lend an element from the collection. For writes, add
`[operators.indexMut]` with the same key and element types.

```ts {file="row.ts" call="price()" gives="25"}
import { operators } from "lang:arithmetic";

class Row {
    private items: int32[2];
    constructor() { this.items = [15, 20]; }
    [operators.index](this: Row, i: uint32): borrow<int32, this> {
        return this.items[i];
    }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> {
        return this.items[i];
    }
}

export function price(): int32 {
    let row = new Row();
    row[1] += 5;
    return row[1];
}
```

The update evaluates the row and key once. It calls the mutable method
once and checks the position before adding five. Reading the result
calls the read method. A read method alone supports a read-only collection.

## Refuse a write

Without `[operators.indexMut]` the brackets only read. An assignment
finds no operation for the write.

```ts {file="days.ts" refused="INDEX02"}
import { operators } from "lang:arithmetic";

class Days {
    private names: string[2];
    constructor() { this.names = ["Mon", "Tue"]; }
    [operators.index](this: Days, i: uint32): borrow<string, this> {
        return this.names[i];
    }
}

export function rename(): void {
    let days = new Days();
    days[0] = "Monday";
}
```

## Continue with a loop

A class works in a loop when it supplies a cursor. See
[A loop over a class of your own](cursors.md). For a collection that
manages its own storage, see [Blocks and cells](blocks.md). A class that
holds a single value can [lend it through `.value`](../types/operators.md#give-access-to-the-content-with-value).
