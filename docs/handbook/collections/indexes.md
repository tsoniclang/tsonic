---
title: "Checked indexes"
description: "An index gives the position of one element. Use Index with a fixed array to check a position once and pass it to several operations that need the same size."
spec: ["GENERICS.md", "lld/04-unions.md", "lld/17-arrays.md"]
---

## Read a position supplied by a caller

A [fixed array](arrays.md) of size three has indexes 0, 1 and 2. A `uint32` holds any of these numbers, but it also holds 3. The read checks that the position fits.

```ts {file="shelves.ts" call="shelf(2)" gives='"top"'}
export function shelf(position: uint32): string {
    const labels = ["bottom", "middle", "top"];
    return labels[position];
}
```

A position outside the array [raises an error](../errors/throwing.md) when the read runs. A bad position written directly at the read is a [compiler error](arrays.md).

```ts {file="shelves.ts" call="shelf(3)" throws="The index is out of range"}
export function shelf(position: uint32): string {
    const labels = ["bottom", "middle", "top"];
    return labels[position];
}
```

## Check the position before the read

Use `Index.from<3>(position)` to check a position once. It returns an
`Index<3>` for 0, 1 or 2. Any other input throws `The index is out of range`.
No position fits an empty array. The class comes from `common:index`,
which `common:prelude` re-exports.

```ts {file="check.ts" call="label(1)" gives='"middle"'}
export function label(position: uint32): string {
    const names = ["bottom", "middle", "top"];
    const checked = Index.from<3>(position);
    return checked.of(names);
}
```

If a missing position is ordinary input, test it first.

```ts {file="shelves.ts" call="[shelf(0), shelf(3)]" gives='["bottom", "Choose another shelf"]'}
export function shelf(position: uint32): string {
    const labels = ["bottom", "middle", "top"];
    if (position >= 3) { return "Choose another shelf"; }
    return labels[position];
}
```

## Match the size exactly

Pass the checked position to code that works on arrays of the same size.
`position.of(names)` reads the element. `position.ofMut(counts)` gives
exclusive access to the element of a writable array.

```ts {file="print.ts" result="compiles"}
import { replace } from "common:ownership";

export function reset(counts: mut<uint32[3]>, position: Index<3>): uint32 {
    return replace(position.ofMut(counts), 0);
}
```

An `Index<4>` could hold 3. It cannot be used with `uint32[3]`.
Use an ordinary `uint32` to index a [list](lists.md) or [slice](slices.md)
whose length is known only at run time.

## Reuse one index in several arrays

The same checked position selects the stock and the target on one shelf.

```ts {file="stock.ts" result="compiles"}
export function shortfall(
    counts: uint32[3],
    targets: uint32[3],
    at: Index<3>
): uint32 {
    const stock = at.of(counts);
    const target = at.of(targets);
    if (stock >= target) { return 0; }
    return target - stock;
}
```

For `counts` equal to `[1, 2, 5]` and `targets` equal to `[2, 5, 5]`,
passing `Index.from<3>(1)` gives a shortfall of 3.
