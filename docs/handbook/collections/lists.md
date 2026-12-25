---
title: "Lists"
description: "A list holds a changing number of elements of one type. Give the list a type with empty brackets and use its count to see how many elements it holds."
spec: ["lld/17-arrays.md", "OWNERSHIP.md", "RESOURCES.md"]
---

## Add an item

Write `string[]` to ask for a list of strings. The variable needs `let` because adding an item changes the list. The first item has index zero.

```ts {file="line.ts" call="first()" gives='"Tea"'}
export function first(): string {
    let orders: string[] = [];
    orders.add("Tea");
    orders.add("Coffee");
    return orders[0];
}
```

Unlike a TypeScript array, a list has `add` and `count`. A literal without a type normally makes a [fixed array](arrays.md). An empty literal needs the type because there is no first value to tell the compiler what its elements should be.

```ts {file="line.ts" refused="CALL06"}
export function orders(): void {
    let drinks = [];
}
```

```errors
let drinks = [];
             ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other. Empty brackets do not say the type of the elements. Write the type of the place, as in const names: string[] = [];
```

Give the element type even if the first item arrives later. A list initialized with some values can also grow.

```ts {file="line.ts" call="orders()" gives="3"}
export function orders(): uint32 {
    let drinks: string[] = ["Tea", "Coffee"];
    drinks.add("Water");
    return drinks.count;
}
```

## Choose a list operation

| In TypeScript | In Tsonic |
| --- | --- |
| `push` | `add` appends one item. |
| `length` | `count` gives the current size. |
| `splice` | [Insert and remove](editing.md) individual elements. |
| `slice` copies a range. | [A slice](slices.md) lends the range. Spread it to copy the elements. |
| `concat` | [Spread](spread.md) the elements into a new list. |
| `includes` and `map` | [Search or transform](algorithms.md) with a loop or a function. |

## Read and change elements

Each read or update checks the index against the current count. A list has no empty spaces between elements. To extend it, use `add` or [insert](editing.md). Assigning at the count is already out of range.

```ts {file="marks.ts" call="corrected()" gives="12"}
export function corrected(): int32 {
    let marks: int32[] = [8, 11];
    marks[1] += 1;
    return marks[1];
}
```

A [for…of loop](../functions/for-of.md) reads items in order. While it reads the list, the list cannot change. Use a second list to collect selected values.

```ts {file="sizes.ts" call="selected()" gives="2"}
export function selected(): uint32 {
    const sizes = [3, 10, 7, 20];
    let large: int32[] = [];
    for (const size of sizes) {
        if (size >= 10) large.add(size);
    }
    return large.count;
}
```

## Reserve space and change the count

Use `reserve` to ask for space for a total number of elements. It leaves the count unchanged. On JavaScript the engine controls space for ordinary lists, so the request only evaluates its inputs. A list of bytes can reserve storage there too.

Use `resize` to change the count. It copies the supplied value into each new position or [releases](../errors/release-order.md) the excess elements. The type has to allow [copying](../ownership/copying.md).

```ts {file="week.ts" call="readings()" gives='"1 before, 3 after, last 0"'}
export function readings(): string {
    let values: int32[] = [8];
    values.reserve(7);
    const before = values.count;
    values.resize(3, 0);
    return `${before} before, ${values.count} after, last ${values[2]}`;
}
```

Use `clear` to remove all the elements. The amount of storage kept for later additions depends on the target.

```ts {file="week.ts" call="reset()" gives="0"}
export function reset(): uint32 {
    let readings: int32[] = [9, 7, 8];
    readings.resize(2, 0);
    readings.clear();
    return readings.count;
}
```

## Hand a list to another owner

The list owns its elements. An item that [must be finished](../errors/finish.md) cannot be put in a list. The list itself has one owner. An input of type `int32[]` can read the original list during a call. To keep it, the function asks for `owned<int32[]>` and the caller gives it up with `move`.

```ts {file="batch.ts" call="take()" gives="3"}
function submit(values: owned<int32[]>): uint32 {
    return values.count;
}

export function take(): uint32 {
    let readings: int32[] = [2, 4, 8];
    return submit(move(readings));
}
```

Use a [spread](spread.md) to build a separate list of elements that can be copied. The list itself has no copy operation.

```ts {file="batch.ts" refused="CAP04"}
export function duplicate(): uint32 {
    const readings: int32[] = [2, 4, 8];
    const second = copy(readings);
    return second.count;
}
```

```errors
const second = copy(readings);
                    ^ CAP04 The value does not support the requested copy.
```

## Record a week of deliveries

The list starts empty. Each incoming quantity fills a new day. A loop reads the finished list to compute the total, then the program clears it for the next week.

```ts {file="deliveries.ts" call="report()" gives='"3 days, 26 parcels"'}
function total(days: uint32[]): uint32 {
    let result: uint32 = 0;
    for (const quantity of days) {
        result = checked(result + quantity);
    }
    return result;
}

function describe(days: uint32[]): string {
    const parcels = total(days);
    return `${days.count} days, ${parcels} parcels`;
}

export function report(): string {
    let days: uint32[] = [];
    days.reserve(7);

    days.add(7);
    days.add(11);
    days.add(8);

    const summary = describe(days);
    days.clear();

    return summary;
}
```
