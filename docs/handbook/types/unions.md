---
title: "Unions and narrowing"
description: "A union lists the types a value can have. Test the value to find out which operations are available at a particular point."
spec: ["VALUES.md", "lld/04-unions.md", "lld/20-records-and-patterns.md"]
---

## Accept either of two types

Write `|` between alternatives. A ticket number might be printed as digits or supplied as a text code. Here `is<int32>` leaves only `string` after the first return.

```ts {file="ticket.ts" call='tickets()' gives='"No. 31, AB"'}
function printTicket(ticket: int32 | string): string {
    if (is<int32>(ticket)) {
        return `No. ${ticket}`;
    }
    return ticket;
}

export function tickets(): string {
    return printTicket(31) + ", " + printTicket("AB");
}
```

A union is closed. Repeating an alternative adds nothing. With `type Ticket = int32 | string`, the spelling `Ticket | string` has the same two alternatives. An alias and its expansion count as one.

## Write one alternative per line

The first alternative can start with a vertical bar too. Parentheses group a type. A branch of type `never` contributes no possible value, so this stock count can hold an integer or be missing.

```ts {file="optional.ts" call='available()' gives='0'}
type Stock =
    | (int32)
    | never
    | undefined;

function count(stock: Stock): int32 { return stock ?? 0; }

export function available(): int32 { return count(null); }
```

## Handle a missing value

Add `null` to admit absence. The spelling `undefined` denotes the same case. A check on the left of `&&` lets the right side use the present value.

```ts {file="stock.ts" call='stock()' gives='"empty, 4"'}
function available(count: int32 | null): string {
    if (count !== null && count > 0) {
        return `${count}`;
    }
    return "empty";
}

export function stock(): string {
    return available(undefined) + ", " + available(4);
}
```

Use `??` for a fallback. A zero price is present and skips the right side.

```ts {file="discount.ts" call='price()' gives='0'}
function amount(cents: int32 | null): int32 {
    return cents ?? 100;
}

export function price(): int32 {
    return amount(0);
}
```

## Keep the original numeric type

The number 3 can occur in more than one alternative. A conversion specifies the intended type even when the two values print alike.

```ts {file="units.ts" call='units()' gives='"pieces, kg"'}
function unit(amount: int32 | float64): string {
    return is<int32>(amount) ? "pieces" : "kg";
}

export function units(): string {
    return unit(int32(3)) + ", " + unit(float64(3));
}
```

## Pass a smaller union

A function that handles a wider set accepts a value whose alternatives all fit. A test can establish this before the call.

```ts {file="receipt.ts" call='receipt()' gives='"paid"'}
type Status = string | int32;

function text(value: Status | null): string {
    if (value === null) { return "open"; }
    if (is<int32>(value)) { return `${value}`; }
    return value;
}

function printStatus(value: Status): string {
    return text(value);
}

export function receipt(): string {
    return printStatus("paid");
}
```

Putting a union inside a container gives a different type. A list of `string | int32` may hold both at once. A value of type `string[] | int32[]` is one kind of list throughout.

## Check the value you will use

A variable, a field and an element at a known index can keep the result of a test. Two calls can return different values. Store the result once.

```ts {file="reading.ts" call='reading()' gives='21'}
function read(): int32 | null {
    return 20;
}

export function reading(): int32 {
    const value = read();
    if (value === null) { return 0; }
    return value + 1;
}
```

A write can replace the alternative. The compiler forgets a test when a call can change the tested place. Unrelated fields keep their own facts.

```ts {file="reset.ts" refused="FIELD04"}
type Box = { kg: int32 };
function clear(value: mut<Box | null>): void {
    value = null;
}

function weight(value: mut<Box | null>): int32 {
    if (value === null) { return 0; }
    clear(value);
    return value.kg;
}
```

```errors
return value.kg;
             ^ FIELD04 "kg" found { kg: int32 } | null There is no member with this name. The value can be null. Test it with === null first, or say with ?? what counts instead.
```

Test the value again after the call. At a point where paths meet, every alternative that can still arrive must be handled.

```ts {file="recheck.ts" call='weight()' gives='0'}
type Box = { kg: int32 };
function clear(value: mut<Box | null>): void {
    value = null;
}

export function weight(): int32 {
    let box: Box | null = { kg: 3 };
    clear(box);
    return box === null ? 0 : box.kg;
}
```

When you move a selected value you consume the whole union. To handle more than two alternatives in one place, use a [switch](../functions/switch.md).

## Track a parcel through three states

An order starts with a reference number. On dispatch it gets a tracking code. On delivery it gets a signature. Only a delivered parcel has a signature, so no other state needs an empty one.

```ts {file="parcel.ts" call="journey()" gives='"booked / van 9 / signed by Ali"'}
type Booked = { id: int32 };
type OnRoad = { id: int32, van: int32 };
type Delivered = { id: int32, signature: string };
type Parcel = Booked | OnRoad | Delivered;

function status(parcel: Parcel): string {
    if (is<Booked>(parcel)) { return "booked"; }
    if (is<OnRoad>(parcel)) {
        return `van ${parcel.van}`;
    }
    return "signed by " + parcel.signature;
}

function dispatch(parcel: Booked, van: int32): OnRoad {
    return { id: parcel.id, van };
}

function accept(parcel: OnRoad, signature: string): Delivered {
    return { id: parcel.id, signature };
}

export function journey(): string {
    const first: Booked = { id: 103 };
    const next = dispatch(first, 9);
    const last = accept(next, "Ali");
    return status(first) + " / " + status(next) + " / " + status(last);
}
```
