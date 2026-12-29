---
title: "Collections of your own"
description: "Give a class a key for reading and changing an element. Let a loop borrow its elements through a cursor."
spec: ["lld/26-public-contracts.md", "lld/15-iteration-and-async.md"]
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

## Make a class work in a loop

Use `[operators.iterate]` to return a cursor. The cursor stores a loan of
the collection. Its `[operators.next]` advances one step and returns
`null` when it has no more items.

```ts {file="paint.ts" call="names()" gives='"red green blue"'}
import { operators } from "lang:arithmetic";

class Colours {
    private items: Slice<string>;
    private i: uint32;
    constructor(items: Slice<string>) { this.items = items; this.i = 0; }

    [operators.next](this: mut<Colours>): borrow<string | null, items> {
        if (this.i === this.items.len()) { return null; }
        const at = this.i;
        this.i += 1;
        return this.items[at];
    }
}

class Palette {
    private colours: string[3];
    constructor() { this.colours = ["red", "green", "blue"]; }
    [operators.iterate](this: Palette): origins<Colours, this> {
        return new Colours(this.colours);
    }
}

export function names(): string {
    const paint = new Palette();
    let result = "";
    for (const colour of paint) {
        if (result !== "") { result += " "; }
        result += colour;
    }
    return result;
}
```

The origin `items` says that the item comes from the borrowed slice.
If the method also had an input named `items`, the origin would be ambiguous and the compiler would refuse it.
A cursor cannot lend a temporary that the next step would overwrite.
Each loop gets a fresh cursor. On an early exit the loop ends the item,
then the cursor, then any temporary collection.

Use a [sequence](../concurrency/sequences.md) to yield owned values when
`null` itself must be an item. For a collection that manages its own
storage, see [Blocks and cells](blocks.md).
