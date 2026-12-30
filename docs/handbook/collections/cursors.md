---
title: "A loop over a class of your own"
description: "Use a cursor to lend items to a loop, one at a time."
spec: ["LANGUAGE.md"]
---

## Make a class work in a loop

A palette lends its list of colours to a cursor. The cursor owns the position.
`[operators.iterate]` runs once when the loop starts. `[operators.next]`
advances the position and returns a colour or `null`.

```ts {file="paint.ts" call="names()" gives='"red green blue"'}
import { operators } from "lang:arithmetic";

class Walk {
    private readonly values: borrow<string[], values>;
    private i: uint32;

    constructor(values: string[]) {
        this.values = values;
        this.i = 0;
    }

    [operators.next](this: mut<Walk>): borrow<string | null, values> {
        if (this.i === this.values.len()) { return null; }
        const at = this.i;
        this.i += 1;
        return this.values[at];
    }
}

class Palette {
    private items: string[];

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
palette. In `borrow<string | null, values>` the name is the origin of the
field that holds the loan. The result can refer to the colours even after
the cursor advances. A temporary string built inside the cursor cannot
supply this loan. A method input called `values` would make the origin
ambiguous, and the compiler would refuse the method.

The loop ends the current item, then the cursor and finally the temporary
palette. A `continue` ends just that round. A `break` leaves the loop
without asking for another colour. If making the cursor fails, only the
palette needs cleanup.

## Read different containers

A `Slice<T>` can read an array, list or slice. When your own
class needs a separate walking order, give it one public synchronous pair
of cursor methods. Ordinary methods named `iterate` and `next` do not
make a class iterable. An absent or ambiguous pair gives `LOOP03`.

Use a [sequence](../concurrency/sequences.md) to yield owned values when
`null` itself must be an item. Access by a key in brackets is a separate
pair of methods, described in [Collections of your own](indexed.md).
