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

When a caller can enter an invalid number, use `Index.from<3>`. The number between angle brackets is the size. The result is an `Index<3>` if it fits or [null](../basics/absence.md) otherwise.

```ts {file="shelves.ts" call="[shelf(0), shelf(3)]" gives='["bottom", "Choose another shelf"]'}
export function shelf(position: uint32): string {
    const labels = ["bottom", "middle", "top"];
    const index = Index.from<3>(position);
    if (index === null) {
        return "Choose another shelf";
    }
    return labels[index];
}
```

There is no unchecked constructor. For a size of zero no position can pass.

```ts {file="empty.ts" call="available(0)" gives="false"}
export function available(position: uint32): boolean {
    return Index.from<0>(position) !== null;
}
```

## Match the size exactly

An `Index<4>` may contain 3. The type cannot prove that the number fits a three-element array.

```ts {file="wrong.ts" refused="INDEX02"}
function label(names: string[3], position: Index<4>): string {
    return names[position];
}
```

```errors
return names[position];
             ^ INDEX02 expected uint32 found Index<4> Use an index type valid for this collection and length.
```

Use the same number on the input and the array. The compiler then needs no second bounds check. A position checked for a fixed size does not establish the current size of a [list](lists.md) or a [slice](slices.md). Use an ordinary `uint32` there.

```ts {file="print.ts" call="show(1)" gives='"middle"'}
function label(names: string[3], position: Index<3>): string {
    return names[position];
}

export function show(raw: uint32): string {
    const position = Index.from<3>(raw);
    if (position === null) { return "unknown"; }
    return label(["bottom", "middle", "top"], position);
}
```

## Reuse one index in several arrays

These shelves have three names, three counts and three reorder levels. One check gives the caller a position that fits all three arrays. It promises only that the position fits. Two checked positions can still name the same element.

```ts {file="stock.ts" call="[report(1), report(2), report(5)]" gives='["middle needs 3", "top is full", "Unknown shelf"]'}
function shortfall(
    counts: uint32[3],
    targets: uint32[3],
    at: Index<3>
): uint32 {
    const stock = counts[at];
    const target = targets[at];
    if (stock >= target) { return 0; }
    return target - stock;
}

export function report(raw: uint32): string {
    const names = ["bottom", "middle", "top"];
    const counts: uint32[3] = [1, 2, 5];
    const targets: uint32[3] = [2, 5, 5];

    const position = Index.from<3>(raw);
    if (position === null) {
        return "Unknown shelf";
    }

    const name = names[position];
    const missing = shortfall(counts, targets, position);
    if (missing === 0) {
        return name + " is full";
    }

    return `${name} needs ${missing}`;
}
```
