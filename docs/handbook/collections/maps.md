---
title: "Maps"
description: "A map associates a key with a value. Use one to look up a price by name, keep a running total for each day or collect several entries under one heading."
spec: ["VALUES.md", "OWNERSHIP.md", "RESOURCES.md"]
---

## Use a named key

A map keeps the exact type of each key. With a [named month](../generics/where.md#name-a-checked-scalar), construct a `Month` for insertion and lookup. Both operations use the same number representation.

```ts {file="months.ts" call="price()" gives="90"}
import { where } from "lang:comptime";

function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;

export function price(): int32 {
    let prices = new Map<Month, int32>();
    prices.set(Month(1), 90);
    return prices[Month(1)];
}
```

## Add and find an entry

The first type in `Map<string, int32>` is the key. The second is the value. Write both types when you create an empty map. Calling `set` a second time with the same key replaces the previous price. The count is the number of different keys.

```ts {file="cafe.ts" call="prices()" gives='"2 drinks, tea 150"'}
export function prices(): string {
    let prices = new Map<string, int32>();
    prices.set("Tea", 125);
    prices.set("Coffee", 180);
    prices.set("Tea", 150);
    return `${prices.len()} drinks, tea ${prices["Tea"]}`;
}
```

A key can be a string, a whole number or a boolean. Floating-point numbers and user-defined types cannot be keys. The map needs one rule for deciding when two keys are equal.

```ts {file="weight.ts" refused="BOUND01"}
export function sizes(): uint32 {
    const prices = new Map<float64, int32>();
    return prices.len();
}
```

```errors
const prices = new Map<float64, int32>();
                       ^ BOUND01 The supplied type does not meet its declared bound.
```

## Look for a key that might be absent

Use `get` to search once. It gives the value for the key, or [null](../basics/absence.md) if the key is missing. A price of zero is present. Use `containsKey` when you need only the answer to that question.

```ts {file="price.ts" call='[price("Water"), price("Juice")]' gives="[0, null]"}
export function price(drink: string): int32 | null {
    let prices = new Map<string, int32>();
    prices.set("Water", 0);
    return prices.get(drink);
}
```

Brackets select the actual place where the map keeps the value. A missing key [raises an error](../errors/throwing.md). Use `set` to add a new key.

```ts {file="price.ts" call='price("Juice")' throws="The key is not in the map"}
export function price(drink: string): int32 {
    const prices = new Map<string, int32>();
    return prices[drink];
}
```

## Change the stored value

A bracket expression can be the destination of an assignment. Here it also gives a helper access to change the price. Looking up a key after calling `containsKey` searches twice.

```ts {file="offer.ts" call='offer("Tea")' gives="100"}
function reduce(price: mut<int32>): void {
    price -= 25;
}

export function offer(drink: string): int32 | null {
    let prices = new Map<string, int32>();
    prices.set("Tea", 125);
    if (!prices.containsKey(drink)) { return null; }
    reduce(prices[drink]);
    return prices[drink];
}
```

## Get the old value back

Use `replace` when you want to keep the old value. It adds the key if it is new. Use `remove` when the entry should leave the map. Both give `null` when there was no previous entry. By contrast, `set` [releases](../errors/release-order.md) the old value during the replacement.

```ts {file="board.ts" call="changes()" gives='"Tea was 125, removed at 150"'}
export function changes(): string {
    let prices = new Map<string, int32>();
    prices.set("Tea", 125);
    const old = prices.replace("Tea", 150) ?? 0;
    const last = prices.remove("Tea") ?? 0;
    return `Tea was ${old}, removed at ${last}`;
}
```

## Keep a missing value under a present key

When the value type can itself contain `null`, `get`, `replace` and `remove` are unavailable. They could not distinguish a missing key from a present key holding `null`. Use `containsKey` and brackets. This rule applies to [generic code](../generics/functions.md) once the compiler knows the value type.

```ts {file="board.ts" call='[status("Tea"), status("Water")]' gives='["Set price", "Unknown drink"]'}
export function status(drink: string): string {
    let prices = new Map<string, int32 | null>();
    prices.set("Tea", null);
    if (!prices.containsKey(drink)) {
        return "Unknown drink";
    }
    const price = prices[drink];
    if (price === null) { return "Set price"; }
    return `${price} cents`;
}
```

## Read a value with one owner

`get` gives a [borrow](../ownership/returns.md) of the value for reading. The map cannot change while the result is in use, even at another key. To keep a number or another value that [copies implicitly](../ownership/copying.md), write its type on the variable, as in `const old: int32 | null = prices.get("Tea");`. The variable then holds a copy.

```ts {file="orders.ts" call="table()" gives='"Tea, Water"'}
export function table(): string {
    let orders = new Map<string, string[]>();
    orders.set("6", ["Tea", "Water"]);
    const drinks = orders.get("6");
    if (drinks === null) { return "Empty"; }
    return drinks.join(", ");
}
```

A map itself cannot be copied or compared with `===`. Use `move` to hand it over. Its entries can have [cleanup](../errors/cleanup.md), but cannot require an explicit [finish](../errors/finish.md).

## Count orders in the order they arrived

A loop visits the keys in the order they were first added. A replacement keeps the position. Removing a key and adding it again puts it last. Access each key and value through `entry.key` and `entry.value`. Both are borrows from the map. Leave the map unchanged until the loop has finished.

The call to `reserve` requests room for that many additional entries. Use `clear` when all entries should go.

```ts {file="orders.ts" call="order()" gives='"Tea 2, Water 1, Coffee 1"'}
function count(orders: Slice<string>): Map<string, uint32> {
    let totals = new Map<string, uint32>();
    totals.reserve(orders.len());
    for (const drink of orders) {
        const previous = totals.get(drink) ?? 0;
        totals.set(drink, previous + 1);
    }
    return move(totals);
}

function display(totals: Map<string, uint32>): string {
    let lines: string[] = [];
    for (const entry of totals) {
        lines.push(`${entry.key} ${entry.value}`);
    }
    return lines.join(", ");
}

export function order(): string {
    const drinks = ["Tea", "Water", "Tea", "Coffee"];
    let totals = count(drinks);

    const result = display(totals);
    totals.clear();
    return result;
}
```
