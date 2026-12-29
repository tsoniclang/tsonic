---
title: "Collections of your own"
description: "Use a cursor to lend items to a loop, one at a time."
spec: ["LANGUAGE.md", "lld/26-public-contracts.md"]
---

## Make a class work in a loop

A palette lends its list of colours to a cursor. The cursor owns the position.
`[operators.iterate]` runs once when the loop starts. `[operators.next]`
advances the position and returns a colour or `null`.

```ts {file="paint.ts" call="names()" gives='"red green blue"'}
import { operators } from "lang:arithmetic";
class Walk {
    values: borrow<string[], values>;
    i: uint32;
    constructor(values: string[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<string | null, this.values> {
        if (this.i === this.values.count) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class Palette {
    items: string[];
    constructor() { this.items = ["red", "green", "blue"]; }
    [operators.iterate](this: Palette): origins<Walk, this> {
        return new Walk(this.items);
    }
}

export function names(): string {
    let result = "";
    for (const colour of new Palette()) {
        if (result !== "") { result += " "; }
        result += colour;
    }
    return result;
}
```

## Keep the backing alive

The annotation `origins<Walk, this>` lets the cursor hold a loan from the
palette. In `borrow<string | null, this.values>` the field names the incoming
loan. The result can refer to the colours even after the cursor advances.
A temporary string built inside the cursor cannot supply this loan.

The loop ends the current item, then the cursor and finally the temporary
palette. A `continue` ends just that round. A `break` leaves the loop
without asking for another colour. If making the cursor fails, only the
palette needs cleanup.

## Read different containers

A `Slice<T>` can read an array, list or slice. When your own
class needs a separate walking order, give it one public synchronous pair
of cursor methods. Ordinary methods named `iterate` and `next` do not
make a class iterable. An absent or ambiguous pair gives `LOOP03`.
