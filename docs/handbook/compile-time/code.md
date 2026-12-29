---
title: "Functions from text"
description: "A library that writes a CSV file needs different field reads for each kind of row. With `code` it can build a function from text and have the compiler check it."
spec: ["lld/23-code.md", "lld/22-ast.md", "lld/07-evaluation.md"]
---

## Start with one arrow

Most programs never need `code`. Try a [generic function](../generics/functions.md) when the same operations work on several types, or [pass a function](../functions/callbacks.md) when the caller can provide the operation.

The type between angle brackets says what the generated function takes and returns. Supply a record with the source text and a list of type references. An empty list works when the text needs no extra type names.

```ts {file="double.ts" call='cost(12)' gives='24'}
import { code } from "lang:comptime";

export function cost(cents: int32): int32 {
    const twice = code<(n: int32) => int32>({
        text: "n => n * 2",
        types: []
    });
    return twice(cents);
}
```

Here a hand-written arrow would suffice. The reason to generate text is to change the operations according to the [structure of a type](generation.md). The argument of `code` runs in the compiler. The function it produces can be called with data that arrives later.

## Use names from the module

The generated arrow can call a helper in the same file. A block can contain declarations, conditions and returns.

```ts {file="fee.ts" call='fee(50)' gives='75'}
import { code } from "lang:comptime";

function minimum(cents: int32): int32 {
    return cents < 75 ? 75 : cents;
}

export function fee(amount: int32): int32 {
    const quote = code<(n: int32) => int32>({
        text: "n => { const rate = minimum(n); return rate; }",
        types: []
    });
    return quote(amount);
}
```

The text can use its parameters, its locals, types supplied by the surrounding generic function, file declarations and imports. A private member of a class stays private. For a namespace import or a name supplied by the target, the source files must already request the member. A request that appears only in the generated text can give `CODE06`.

## Pass a changing value as an input

The generated arrow cannot capture an ordinary local, a parameter of its surrounding function or the surrounding `this`. Here the text has no variable named `fee`.

```ts {file="capture.ts" refused="BIND04"}
import { code } from "lang:comptime";

export function quote(fee: int32): int32 {
    const add = code<(n: int32) => int32>({
        text: "n => n + fee",
        types: []
    });
    return add(100);
}
```

```errors
const add = code<(n: int32) => int32>({
            ^ BIND04 "fee" No value with this name is visible here.
```

Include the fee in the function type and supply it when calling the generated function.

```ts {file="extra.ts" call='quote(25)' gives='125'}
import { code } from "lang:comptime";

export function quote(fee: int32): int32 {
    const add = code<(n: int32, extra: int32) => int32>({
        text: "(n, extra) => n + extra",
        types: []
    });
    return add(100, fee);
}
```

## Match the requested function type

Leaving out the function type gives `CODE01`. The text has to supply one plain arrow of that signature. A second arrow, a bound, a default, `async`, `await`, `yield` or another statement after the arrow is refused. Spaces and comments may follow.

```ts {file="second.ts" refused="CODE02"}
import { code } from "lang:comptime";

export function price(): int32 {
    const read = code<() => int32>({
        text: "() => { const amount = () => 5; return amount(); }",
        types: []
    });
    return read();
}
```

```errors
const read = code<() => int32>({
             ^ CODE02 The text of this `code` is not one plain arrow. There is no other arrow in the text of `code`. Write a function in the module and call it.
```

Move a helper to the file as in `minimum`. If the text is valid but its inputs differ from the requested type, the compiler reports the signature mismatch.

```ts {file="arity.ts" refused="CODE07"}
import { code } from "lang:comptime";

export function price(): int32 {
    const read = code<(n: int32) => int32>({
        text: "(a, b) => a + b",
        types: []
    });
    return read(5);
}
```

```errors
const read = code<(n: int32) => int32>({
             ^ CODE07 The arrow in the text does not fit the function type of this `code`. The arrow has another number of inputs than the function type of `code`.
```

## Keep the two stages separate

A module initializer or a [comptime request](comptime.md) cannot depend on a generated function. The text is still being prepared when that work runs.

```ts {file="early.ts" refused="CODE03"}
import { code } from "lang:comptime";

const price = code<() => int32>({ text: "() => 50", types: [] });
```

```errors
const price = code<() => int32>({ text: "() => 50", types: [] });
              ^ CODE03 What runs in the compiler comes to a `code`, which has no function yet. This is computed while the compiler runs, and no function is made then. Write `code` in a function.
```

Nor can the text ask for another `code`, `comptime` or `ast` operation. Do that calculation when building the text.

```ts {file="inside.ts" refused="CODE04"}
import { code } from "lang:comptime";

export function quote(): int32 {
    const read = code<() => int32>({
        text: "() => comptime(50)",
        types: []
    });
    return read();
}
```

```errors
const read = code<() => int32>({
             ^ CODE04 This cannot stand in the text of a `code`. A text of `code` cannot name this.
```

## Build the text before the call

A helper can produce the description required by `code`. The limit is fixed when the compiler constructs the function. The quantity is an ordinary input to the resulting program.

```ts {file="limit.ts" call='[limit(2),limit(8)]' gives='[2,5]'}
import { code } from "lang:comptime";
import { TypeReference } from "common:ast";

type Source = { text: string, types: TypeReference[] };

function cap(limit: int32): Source {
    const body = `n => n > ${limit} ? ${limit} : n`;
    return { text: body, types: [] };
}

export function limit(quantity: int32): int32 {
    const apply = code<(n: int32) => int32>(cap(5));
    return apply(quantity);
}
```

An error in generated text is reported at the request that produced it. A failure while calling a valid generated function follows the same rules as a [hand-written function](../errors/throwing.md).
