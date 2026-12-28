---
title: "Operations that can throw"
description: "Catch an error from an ordinary operation, check the input first or choose an operation that reports a missing value."
spec: ["lld/08-failure.md", "RESOURCES.md", "VALUES.md", "lld/15-iteration-and-async.md"]
---

## Look up a key

An index outside an array throws. So does looking up a missing key with square brackets in a map.

```ts {file="price.ts" call='price("orange")' throws="The key is not in the map"}
export function price(fruit: string): int32 {
    let cents = new Map<string, int32>();
    cents.set("pear", 95);
    return cents[fruit];
}
```

When an item can be out of stock, ask the map with `get`. It returns `null` for a missing entry. Here `??` supplies the price to show in that case.

```ts {file="offer.ts" call='[offer("pear"), offer("orange")]' gives="[95, 0]"}
export function offer(fruit: string): int32 {
    let cents = new Map<string, int32>();
    cents.set("pear", 95);
    return cents.get(fruit) ?? 0;
}
```

Use a [result with alternatives](results.md) if zero is already a valid price.

## Count in whole numbers

Dividing two integers produces an integer. Division and remainder by zero throw. The compiler can tell that a fixed divisor like 12 is safe. If the caller supplies the divisor, zero is possible.

```ts {file="share.ts" call="share(48, 0)" throws="Division by zero"}
export function share(boxes: int32, vans: int32): int32 {
    return boxes / vans;
}
```

Integer addition normally wraps when the result is too large. Use `add` from `common:checked` to report overflow. On a signed 8-bit integer the largest result is 127.

```ts {file="counter.ts" call="advance(127)" throws="The result does not fit the type"}
import { add } from "common:checked";

export function advance(counter: int8): int8 {
    return add(counter, 1);
}
```

Check [integer conversions](../basics/conversions.md) if losing high bits would be a mistake. Both this conversion and the addition above report overflow.

```ts {file="channel.ts" call="channel(256)" throws="The result does not fit the type"}
import { toUint8 } from "common:checked";

export function channel(level: int32): uint8 {
    return toUint8(level);
}
```

Converting a floating point value to an integer always checks its range. This also rejects `NaN`, a floating point result that represents no number. A failed conversion here says “value” where an overflow says “result”.

```ts {file="shade.ts" call="shade(300.5)" throws="The value does not fit the type"}
export function shade(level: float64): uint8 {
    return uint8(level);
}
```

## Recognize an error from the language

The operations of the language throw errors with a fixed text. A [handler](throwing.md) reads it from `error.message`.

| Operation | Message |
| --- | --- |
| Index outside the collection | The index is out of range |
| Read an absent map entry with square brackets | The key is not in the map |
| Divide by zero or take the remainder with a zero divisor on integers | Division by zero |
| Shift by at least the width of the integer | The shift count is out of range |
| Convert an out-of-range floating point value to an integer | The value does not fit the type |
| Overflow in checked arithmetic or a checked integer conversion | The result does not fit the type |
| Use a position from a different string | The position belongs to another text |
| Give an end position before the start | The end is before the start |
| Split at an empty separator | The separator is empty |
| Ask for a group the pattern lacks | The pattern has no such group |
| Take the same lock again on one thread | The lock is already held |

## Keep the message of a compile-time error

A calculation in the compiler can create an error and read its message. The error object itself cannot leave the calculation as a [constant](../compile-time/constants.md).

```ts {file="failure.ts" refused="CONST03"}
import { comptime } from "lang:comptime";

export function problem(): Error {
    return comptime(new Error("Missing name"));
}
```

```errors
return comptime(new Error("Missing name"));
       ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant.
```

Return the text instead when that is all the program needs at run time.

```ts {file="message.ts" call="problem()" gives='"Missing name"'}
import { comptime } from "lang:comptime";

export function problem(): string {
    return comptime(new Error("Missing name").message);
}
```

## Check the whole call

A function can fail without a `throw` statement. Read the operations it uses and the functions it calls. Calling an unknown function or an interface method can fail. The compiler looks at the body when it knows which one will run. For an external call it uses the [declared contract](../modules/external.md).

A [task](../concurrency/async.md) delivers its failure when you wait for its result. A [sequence](../concurrency/sequences.md) can fail as you ask for the next item. [Closing either one](release-order.md) can also throw. This matters inside a [cleanup method](cleanup.md) and while you hold an object you [must finish](finish.md).

## Reject a shipment that exceeds a limit

This program reads the weight per carton from a table. It counts in grams. A large order can exceed the range of a 32-bit integer even though each input fits. The handler reports the operation that stopped the calculation.

```ts {file="shipment.ts" call='[quote("books", 3), quote("tools", 200000), quote("toys", 1)]' gives='["7500 g", "tools. The result does not fit the type", "toys. The key is not in the map"]'}
import { multiply } from "common:checked";

function loadTable(): Map<string, int32> {
    let grams = new Map<string, int32>();
    grams.set("books", 2500);
    grams.set("tools", 15000);
    return move(grams);
}

function weight(
    grams: Map<string, int32>,
    item: string,
    count: int32
): int32 {
    const one = grams[item];
    return multiply(one, count);
}

export function quote(item: string, count: int32): string {
    if (count < 1) { return "No cartons"; }
    const table = loadTable();
    try {
        const total = weight(table, item, count);
        return `${total} g`;
    } catch (error) {
        return item + ". " + error.message;
    }
}
```

For tools the lookup succeeds and the multiplication fails. For toys the lookup fails before the multiplication starts. The one handler around `weight` catches both errors.
