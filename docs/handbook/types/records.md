---
title: "Records"
description: "A record keeps related values together. Each field has a name and a type, and every record of the same type has exactly the same fields."
spec: ["lld/20-records-and-patterns.md", "LANGUAGE.md", "OWNERSHIP.md"]
---

## Make a record and read a field

Put the fields between braces. Separate a name from its value with `:` and use a dot to read it. A shop can keep the quantity and the price per item together on one line of a receipt.

```ts {file="receipt.ts" call="total()" gives="375"}
export function total(): int32 {
    const line = { item: "pear", units: 3, cents: 125 };
    return line.units * line.cents;
}
```

Here `item` is a `string` and the two numbers are `int32`. Without an expected type the compiler gives each field the type its value would have on its own. A price of `1.25` would give that field the type `float64`.

Use at least one field. Write each name once, as an identifier. For example, write `item` in place of `"item"` or `[key]`, and `line.item` in place of `line["item"]`.

## Give the fields a type

Use `type` to name a record you need in several places. The name is an alias. Two aliases can name the same record, even in different files. The order of the fields makes no difference.

```ts {file="subtotal.ts" call="subtotal()" gives="250"}
type Price = { cents: int32, units: int32 };
type Order = { units: int32, cents: int32 };

function cost(line: Price): int32 {
    return line.units * line.cents;
}

export function subtotal(): int32 {
    const units = 2;
    const order: Order = { units, cents: 125 };
    return cost(order);
}
```

The short form `{ units }` means `{ units: units }`. It reads the variable once. The usual rules for copying and moving apply.

An alias can take types as inputs, as in [`type Pair<A, B> = { first: A, second: B }`](aliases.md).

## Add up a list of records

A record can contain another record. Here the price belongs to a product and each line adds a quantity. The type `Line[]` tells the compiler to make a list.

```ts {file="basket.ts" call="basket()" gives="450"}
type Product = { name: string, cents: int32 };
type Line = { product: Product, units: int32 };

export function basket(): int32 {
    const lines: Line[] = [
        { product: { name: "pear", cents: 125 }, units: 2 },
        { product: { name: "melon", cents: 200 }, units: 1 }
    ];
    let total = 0;
    for (const line of lines) {
        total += line.product.cents * line.units;
    }
    return total;
}
```

## Say when a value is missing

A field whose type allows `null` still needs a value. Leaving it out gives an error.

```ts {file="missing.ts" refused="RECORD01"}
type Delivery = { street: string, gate: string | null };

export function address(): Delivery {
    return { street: "Market Road" };
}
```

```errors
return { street: "Market Road" };
       ^ RECORD01 "gate" The record has a missing, extra or repeated field. To omit a field from an owned source, write const { extra, ...others } = move(a) and spread others.
```

Write `null` when there is no gate number. An expected type also lets you start with an empty list and choose the type of a number. Here `2` fits in a `uint8`.

```ts {file="delivery.ts" call="label()" gives='"Market Road, front door (2 bags)"'}
type Delivery = {
    street: string,
    gate: string | null,
    bags: uint8,
    notes: string[]
};

export function label(): string {
    const stop: Delivery = {
        street: "Market Road", gate: null, bags: 2, notes: []
    };
    const entrance = stop.gate ?? "front door";
    return `${stop.street}, ${entrance} (${stop.bags} bags)`;
}
```

Without a type for `stop`, neither `null` nor `[]` tells the compiler what the field can hold. Replace `gate?: string` with `gate: string | null`. For a `readonly` field use a [class](members.md). For an index signature like `[street: string]: int32`, use `Map<string, int32>`.

## Pass exactly the fields a function expects

In TypeScript a variable with extra fields can often stand in for a smaller object. In Tsonic an extra field changes the type, even when the function never reads it.

```ts {file="extra.ts" refused="CALL03"}
function cost(line: { units: int32, cents: int32 }): int32 {
    return line.units * line.cents;
}

export function total(): int32 {
    const line = { item: "pear", units: 3, cents: 125 };
    return cost(line);
}
```

```errors
return cost(line);
            ^ CALL03 expected { cents: int32, units: int32 } found { cents: int32, item: string, units: int32 } The argument does not match its parameter.
```

Give `cost` the smaller record with `return cost({ units: line.units, cents: line.cents })`. Field types must match too, all the way down through nested records.

If the function should accept any value with those fields, use a [field bound](../generics/fields.md).

## Change a copy and compare the fields

A record is copied on assignment if all its fields are copied that way. Use `let` for a record you want to change, or `mut` for an input you want to change in the caller.

```ts {file="discount.ts" call="samePrice()" gives="false"}
function discount(line: mut<{ cents: int32 }>): void {
    line.cents -= 25;
}

export function samePrice(): boolean {
    const regular = { cents: 125 };
    let sale = regular;
    discount(sale);
    return regular.cents === sale.cents;
}
```

The sale price is 100 cents. The regular price stays at 125. You cannot use `===` on whole records, so compare the fields that matter to your decision.

A list and a record containing one both have to move to change owners. To keep the original, [build a new list](spread.md#decide-who-owns-the-fields) from elements that allow an implicit copy. When you [move just one field](../ownership/partial.md), fill its place again on every path.

A field can hold a [class that stores a borrow](../ownership/views.md). A direct borrow or a `Slice` cannot itself be a record field. The fields also determine whether the record can cross a thread boundary or needs to be finished.

## Evaluate the fields in order

Values run from left to right, as in [a call with several inputs](../functions/assignment.md). The [order of release](../errors/release-order.md) depends on whether a later field throws or the record is complete.

## Call a function in a field

A field can hold a [function](../functions/callbacks.md). If `packing` holds a field `charge` of type `(cents: int32) => int32`, call it with `packing.charge(375)`. The expression that produces the record runs once.

A record has no methods of its own and cannot implement an interface. Use a [class](classes.md) for those features.

## Refer back to a record

A record alias cannot name itself, even inside a list. Here the compiler finds `Section` again while working out what `Section` means.

```ts {file="cycle.ts" refused="BIND03"}
type Section = { name: string, children: Section[] };
```

```errors
type Section = { name: string, children: Section[] };
                                         ^ BIND03 Expanding this type alias leads back to its own definition.
```

Give the children a class of their own. The class has a name that can stand in the record before the compiler knows the types of all the class fields. The list keeps the children outside their parent.

```ts {file="catalogue.ts" call="sections()" gives="1"}
type Section = { name: string, children: Category[] };

class Category {
    section: Section;
    constructor(name: string) {
        this.section = { name, children: [] };
    }
}

export function sections(): uint32 {
    let shop = new Category("Food");
    shop.section.children.push(new Category("Fruit"));
    return shop.section.children.len();
}
```

## Print an order confirmation

The shop keeps each item and its quantity in a line. An order has a customer and a list of lines. The total function reads the list so that the confirmation can still use the customer's name.

```ts {file="order.ts" call="confirmation()" gives='"Mira, 2 lines, 650 cents"'}
type Item = { name: string, cents: int32 };
type Line = { item: Item, quantity: int32 };
type Order = { customer: string, lines: Line[] };

function amount(order: Order): int32 {
    let sum = 0;
    for (const line of order.lines) {
        sum += line.item.cents * line.quantity;
    }
    return sum;
}

export function confirmation(): string {
    const tea: Item = { name: "tea", cents: 250 };
    const milk: Item = { name: "milk", cents: 150 };
    const order: Order = {
        customer: "Mira",
        lines: [
            { item: tea, quantity: 2 },
            { item: milk, quantity: 1 }
        ]
    };
    const cents = amount(order);
    const count = order.lines.len();
    return `${order.customer}, ${count} lines, ${cents} cents`;
}
```
