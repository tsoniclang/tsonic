---
title: "Returning a borrow"
description: "A borrowed result gives the caller access to storage that already exists. Write `borrow<T>` to read the place or `mut<T>` to change it."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/04-unions.md", "lld/18-text-and-maps.md"]
---

## Read part of an input

Here the only input supplies the storage. The result is a borrow of the first list element. The item stays in the list.

```ts {file="first.ts" call='firstCode()' gives='"T9"'}
type Ticket = { code: string };

function first(queue: Ticket[]): borrow<Ticket> {
    return queue[0];
}

export function firstCode(): string {
    const queue: Ticket[] = [{ code: "T9" }];
    const ticket = first(queue);
    return ticket.code;
}
```

The compiler infers the source when there is only one possible input. That source is the [origin](origins.md). A variable initialized from a borrowed result keeps the borrow.

## Change the original through the result

A writable result needs a writable source. Bind the result with `let`. Assigning through that name changes the original element.

```ts {file="correct.ts" call='total()' gives='12'}
function first(amounts: mut<int32[]>): mut<int32, amounts> {
    return amounts[0];
}

export function total(): int32 {
    let amounts: int32[] = [10, 8];
    let amount = first(amounts);
    amount += 2;
    return amounts[0];
}
```

The name `amount` keeps denoting the same place. A `const` binding to a writable result allows only reads through that name while the borrow stays exclusive.

## Finish using the borrow before changing the source

Reading a borrowed result after a change would require the old storage to remain available across that change.

```ts {file="late.ts" refused="LOAN02"}
function first(prices: int32[]): borrow<int32> {
    return prices[0];
}

export function change(): int32 {
    let prices: int32[] = [10];
    const old = first(prices);
    prices[0] = 20;
    return old;
}
```

```errors
return old;
       ^ LOAN02 This access conflicts with a loan that is still live.
```

Copy the number while it is available. The copy has its own value.

```ts {file="snapshot.ts" call='change()' gives='10'}
function first(prices: int32[]): borrow<int32> {
    return prices[0];
}

export function change(): int32 {
    let prices: int32[] = [10];
    const old = first(prices).clone();
    prices[0] = 20;
    return old;
}
```

## Put absence inside the borrow

A map lookup can lend a value that may be missing. Put `null` inside the borrowed type. A borrow cannot itself be a member of a union.

For a list of prices, `get` lends the list. The following function can pass that borrow on to the caller.

```ts {file="lookup.ts" call="price()" gives="75"}
function find(
    prices: Map<string, int32[]>,
    key: string
): borrow<int32[] | null, prices> {
    return prices.get(key);
}

export function price(): int32 {
    let prices = new Map<string, int32[]>();
    prices.set("tea", [75, 80]);
    const options = find(prices, "tea");
    if (options === null) { return 0; }
    return options[0];
}
```

A map of numbers copies the number out of the map. A function cannot return a borrow of that temporary result.

```ts {file="copy.ts" refused="LOAN01"}
function find(
    prices: Map<string, int32>,
    key: string
): borrow<int32 | null, prices> {
    return prices.get(key);
}
```

```errors
return prices.get(key);
       ^ LOAN01 This cannot be lent here, or the loan does not allow what is done with it. The value is made here, and only a place that exists longer can be lent. Give the value itself.
```

Return `int32 | null` by value for those prices.

## Return a value that can outlive the call

A local ends with the function. A borrowed input named in the result cannot stand in for a local.

```ts {file="local.ts" refused="ORIGIN02"}
function next(start: int32): borrow<int32, start> {
    const step = start + 1;
    return step;
}
```

```errors
return step;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

Return a plain `int32` for a calculation. For a borrow, return a place supplied by the caller as in `first`.

## Correct a booking in place

The booking desk keeps one list of reservations. A helper checks the position and lends one booking for change. The desk can read the full list again once the correction is complete.

```ts {file="desk.ts" call="label()" gives='"Tariq, seat 8"'}
type Booking = { name: string, seat: int32 };

function booking(
    rows: mut<Booking[]>,
    index: uint32
): mut<Booking, rows> {
    return rows[index];
}

function changeSeat(
    rows: mut<Booking[]>,
    index: uint32,
    seat: int32
): void {
    let selected = booking(rows, index);
    selected.seat = seat;
}

export function label(): string {
    let rows: Booking[] = [
        { name: "Ira", seat: 4 },
        { name: "Tariq", seat: 5 }
    ];
    changeSeat(rows, 1, 8);
    return `${rows[1].name}, seat ${rows[1].seat}`;
}
```
