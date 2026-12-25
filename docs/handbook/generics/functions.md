---
title: "Generic functions"
description: "A type parameter gives a function a name for a type that its caller supplies. One body can then work with several kinds of data."
spec: ["GENERICS.md", "lld/05-generics.md", "OWNERSHIP.md"]
---

## Read different kinds of lists

Write the type parameter between angle brackets after the function name. Here `T` is the element type. The two calls use `string` and `int32`.

```ts {file="count.ts" call='orders()' gives='"2 names, 3 sizes"'}
function count<T>(items: T[]): uint32 {
    return items.count;
}

export function orders(): string {
    const names: string[] = ["tea", "milk"];
    const sizes: int32[] = [2, 5, 10];
    return `${count(names)} names, ${count(sizes)} sizes`;
}
```

The compiler found the element type from each list. You can also write it yourself. An empty literal needs enough information to determine its element type.

```ts {file="empty.ts" call='countEmpty()' gives='0'}
function count<T>(items: T[]): uint32 {
    return items.count;
}

export function countEmpty(): uint32 {
    return count<string>([]);
}
```

## Use the same type twice

Each occurrence of `T` stands for the same type in one call. A borrowed result can use that type too. The result below comes from the input list.

```ts {file="first.ts" call='title()' gives='"Harbour"'}
function first<T>(items: T[]): borrow<T, items> {
    return items[0];
}

export function title(): string {
    const route: string[] = ["Harbour", "Mill"];
    return first(route);
}
```

## Hand a value on

The body cannot assume that an unknown type permits copying. A function that takes ownership can transfer the value directly.

```ts {file="hand.ts" call='size()' gives='2'}
function handOver<T>(item: owned<T>): T {
    return move(item);
}

export function size(): uint32 {
    const batch: string[] = ["A", "B"];
    const received = handOver(move(batch));
    return received.count;
}
```

A borrowed input needs [permission to copy](capabilities.md) if the function must create an independent owner.

## Ask for operations in the signature

The body must work for every permitted type. A call with a record that has a field called `price` cannot establish that every `T` has that field.

```ts {file="missing.ts" refused="FIELD04"}
function charge<T>(item: T): int32 {
    return item.price;
}

export function price(): int32 {
    return charge({ price: 50 });
}
```

```errors
return item.price;
            ^ FIELD04 "price" found T There is no member with this name.
```

A [bound](bounds.md) says which types the caller may choose. A [field bound](fields.md) supplies the field here.

```ts {file="price.ts" call='price()' gives='50'}
function charge<T extends { price: int32 }>(item: T): int32 {
    return item.price;
}

export function price(): int32 {
    return charge({ price: 50 });
}
```

## Translate a TypeScript type expression

The following forms give `SYN03` in Tsonic. Choose the spelling that describes the operation you need.

| TypeScript form | Tsonic approach |
| --- | --- |
| `keyof T` | Use a [field bound](fields.md) for known names or [read the fields during compilation](../compile-time/fields.md) to enumerate names. |
| A mapped type | Use a [record alias](../types/aliases.md) for fixed fields. To produce field-by-field operations, [generate a function for the type](../compile-time/generation.md). |
| A conditional type | Use [overloads](../functions/overloads.md) for different input and result pairs or [a type description](../compile-time/ast.md) to choose a calculation. |
| A generic arrow | Write a [named generic function](#read-different-kinds-of-lists). A [callback](../functions/callbacks.md#call-a-generic-function-inside-an-arrow) can call it. |
| A default type argument on a function | Let the arguments [supply the type](inference.md) or write the type at the call. |

## Total two kinds of order

A caller can supply an operation as an argument. Here the loop handles the quantities and the callback knows how to turn each item into a price. Neither caller has to change its data to use the same total function.

```ts {file="orders.ts" call='compare()' gives='"450 and 700"'}
type Line = { cents: int32, units: int32 };

function total<T>(items: T[], price: (item: T) => int32): int32 {
    let cents = 0;
    for (const item of items) {
        cents += price(item);
    }
    return cents;
}

function lineCost(line: Line): int32 {
    return line.cents * line.units;
}

export function compare(): string {
    const goods: Line[] = [
        { cents: 150, units: 2 },
        { cents: 50, units: 3 }
    ];
    const delivery: int32[] = [
        300,
        400
    ];
    const first = total(goods, lineCost);
    const second = total(delivery, cents => cents);
    return `${first} and ${second}`;
}
```

The second call finds the type of `cents` from the list before checking the arrow. See [inference](inference.md) for how the arguments work together.
