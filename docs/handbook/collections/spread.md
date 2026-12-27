---
title: "Make a list from other collections"
description: "Write three dots before a collection to put its elements into a new list. A single literal can combine individual values, arrays, lists and slices."
spec: ["lld/17-arrays.md", "OWNERSHIP.md"]
---

## Make a separate list

Use `[...prices]` to copy the numbers into a new [list](lists.md). The first list keeps its original values.

```ts {file="prices.ts" call="prices()" gives='"Old 250, new 275"'}
export function prices(): string {
    const old: int32[] = [250, 400];
    let current = [...old];
    current[0] += 25;
    return `Old ${old[0]}, new ${current[0]}`;
}
```

## Combine several sources

Each group of elements keeps its order. A [slice](slices.md) adds only the part you selected. A source can appear more than once if its items can be copied.

```ts {file="route.ts" call="route()" gives='"Home, School, Pool, Park, School, Home"'}
export function route(): string {
    const errands = ["School", "Pool"];
    const venues: string[] = ["Pool", "Park"];
    const stops = [
        "Home", ...errands, ...venues.slice(1),
        ...errands.slice(0, 1), "Home"
    ];
    return stops.join(", ");
}
```

The result is always a list, even when every source has a fixed size. A [fixed array](arrays.md) needs a size that is written in its type or counted from individual items in the literal.

```ts {file="pair.ts" refused="BODY02"}
export function sum(): int32 {
    const fees = [5, 7];
    const pair: int32[2] = [...fees];
    return pair[0] + pair[1];
}
```

```errors
const pair: int32[2] = [...fees];
                       ^ BODY02 expected int32[2] found int32[] The value does not have the type that this place asks for.
```

Write out the elements for a fixed result.

```ts {file="pair.ts" call="sum()" gives="12"}
export function sum(): int32 {
    const fees = [5, 7];
    const pair: int32[2] = [fees[0], fees[1]];
    return pair[0] + pair[1];
}
```

## Transfer items that cannot be copied

Spreading an existing variable copies each element. This needs an element type that [copies implicitly](../ownership/copying.md). A list of lists has elements that cannot be copied.

```ts {file="boxes.ts" refused="BODY04"}
export function boxes(): uint32 {
    const first: int32[][] = [[4, 8]];
    const second = [...first];
    return second.count;
}
```

```errors
const second = [...first];
                   ^ BODY04 expected ImplicitlyCopyable found int32[] This place needs a value of its own, and a value of this type is not copied by itself. Write ...move(…) to give the elements away, or add a copy(…) of each one in a loop.
```

Use `move` on the source to transfer its elements. This hands over the source as well, so it cannot be used afterwards. A fresh result from a call can transfer its elements directly.

```ts {file="boxes.ts" call="boxes()" gives="2"}
function late(): int32[][] {
    return [[9]];
}

export function boxes(): uint32 {
    let first: int32[][] = [[4, 8]];
    const second = [...move(first), ...late()];
    return second.count;
}
```

## Read sources from left to right

A spread adds its elements when its turn comes. A later call can change the original. The values already added to the result stay the same.

```ts {file="history.ts" call="history()" gives='"old, new"'}
function change(label: mut<string[]>): string {
    label[0] = "new";
    return label[0];
}

export function history(): string {
    let label: string[] = ["old"];
    const values = [...label, change(label)];
    return values.join(", ");
}
```

## Choose an element type

A source must have exactly the type of elements the new list needs. To [convert](../basics/conversions.md) a list of bytes to larger numbers, write a loop. A loop also works when a source supports [iteration](../functions/for-of.md) but cannot be spread, such as a string or a set.

```ts {file="readings.ts" call="first()" gives="240"}
export function first(): int32 {
    const bytes: uint8[] = [240, 12];
    let readings: int32[] = [];
    for (const byte of bytes) {
        readings.add(int32(byte));
    }
    return readings[0];
}
```

In a [call with remaining arguments](../functions/rest.md) the dots pass a collection to one parameter. That form follows the parameter's own rules for reading or taking the collection.
