---
title: "New records from existing fields"
description: "Write `...` before a record or an instance of a class to include its public fields. You can add fields and replace a value as you go."
spec: ["lld/20-records-and-patterns.md", "OWNERSHIP.md"]
---

## Replace a field

Put a replacement after its source. The first address keeps its street and house number.

```ts {file="address.ts" call='delivery()' gives='"Lake Road 8"'}
export function delivery(): string {
    const home = { street: "Lake Road", house: 1 };
    const shop = { ...home, house: 8 };
    return `${shop.street} ${shop.house}`;
}
```

When you let the compiler infer the type, the replacement can have a different type. Here a number becomes a text label.

```ts {file="room.ts" call='room()' gives='"Room 4"'}
export function room(): string {
    const booking = { room: 4, nights: 2 };
    const ticket = { ...booking, room: `Room ${booking.room}` };
    return ticket.room;
}
```

## Combine sources

The sources run from left to right, mixed with any fields you write. The compiler copies a field when it reaches its source.

```ts {file="combine.ts" call='label()' gives='"tea, 3 bags"'}
export function label(): string {
    const product = { name: "tea" };
    const order = { count: 3 };
    const line = { ...product, unit: "bags", ...order };
    return `${line.name}, ${line.count} ${line.unit}`;
}
```

In TypeScript a later spread may overwrite an earlier one. Here each field must have one source unless you supply a final value yourself. Putting a replacement first would discard it.

```ts {file="order.ts" refused="RECORD01"}
export function nights(): int32 {
    const booking = { nights: 2 };
    const changed = { nights: 3, ...booking };
    return changed.nights;
}
```

```errors
const changed = { nights: 3, ...booking };
                                ^ RECORD01 "nights" The record has a missing, extra or repeated field. To omit a field from an owned source, write const { extra, ...others } = move(a) and spread others.
```

The name in the message is the one that occurs twice. Write `{ ...booking, nights: 3 }`. If two sources supply the same name, a final written field can replace both.

```ts {file="collision.ts" call='stock()' gives='12'}
export function stock(): int32 {
    const first = { count: 7, fruit: "pear" };
    const second = { count: 5, store: "port" };
    const sum = { ...first, ...second, count: first.count + second.count };
    return sum.count;
}
```

## Select public fields

An instance supplies its public fields, including `readonly` ones. The result is a record. Private fields and methods stay with the class.

```ts {file="class.ts" call='receipt()' gives='"M-12"'}
class Account {
    readonly code: string;
    private balance: int32;
    constructor(code: string) {
        this.code = code;
        this.balance = 0;
    }
}

export function receipt(): string {
    const account = new Account("M-12");
    const publicPart: { code: string } = { ...account };
    return publicPart.code;
}
```

An expected record requires exactly its fields. To remove a public field, use [destructuring](../functions/destructuring.md). A spread of a class with no public fields supplies nothing. Add a field of your own to avoid an empty record.

## Decide who owns the fields

A spread from an existing variable reads the whole value. Each field you keep must allow an implicit copy. A list needs an explicit decision.

```ts {file="borrowed.ts" refused="BODY04"}
type Cart = { items: string[], paid: boolean };

function pay(cart: Cart): Cart {
    return { ...cart, paid: true };
}
```

```errors
return { ...cart, paid: true };
            ^ BODY04 expected ImplicitlyCopyable found string[] This place needs a value of its own, and a value of this type is not copied by itself. The field items is not copied by itself. Write ...move(…) to take the value apart, or give the field its own value after the ... here.
```

A list cannot be copied with `copy`. To keep the original cart, build a new list from its strings. Replacing `items` keeps the spread from trying to copy the list itself.

```ts {file="receipt.ts" call="receipt()" gives='"2 paid, 3 in cart"'}
type Cart = { items: string[], paid: boolean };

function pay(cart: Cart): Cart {
    return { ...cart, items: [...cart.items], paid: true };
}

export function receipt(): string {
    let cart: Cart = { items: ["tea", "milk"], paid: false };
    const sale = pay(cart);
    cart.items.add("sugar");
    return `${sale.items.count} paid, ${cart.items.count} in cart`;
}
```

To use up the old cart, transfer it instead.

```ts {file="move.ts" call='paidCount()' gives='2'}
type Cart = { items: string[], paid: boolean };

export function paidCount(): uint32 {
    const cart: Cart = { items: ["tea", "milk"], paid: false };
    const paid = { ...move(cart), paid: true };
    return paid.items.count;
}
```

A new value gives up its fields, just as in a [pattern that takes a value apart](../functions/destructuring.md). The same restrictions apply to classes with cleanup, required completion, identity or borrowed fields. Replaced parts of a new value live to the end of the statement, even on failure.

## Start with a known set of fields

A union, an interface value or a type parameter leaves the set of fields open. Narrow a union to one member first or write out the fields you need.

```ts {file="union.ts" refused="PATTERN01"}
type Parcel = { kg: int32 } | { grams: int32 };

function wrap(parcel: Parcel): void {
    const wrapped = { ...parcel, gift: true };
}
```

```errors
const wrapped = { ...parcel, gift: true };
                     ^ PATTERN01 expected Record found { grams: int32 } | { kg: int32 } The value has no such parts. Test a union first, use names for a record or a class and positions for an array or a list, and write as many names as there are values.
```
