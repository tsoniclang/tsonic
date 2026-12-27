---
title: "One change at a time"
description: "Several readers can share a place. A writer needs exclusive access to the part it changes until the last use of that access."
spec: ["OWNERSHIP.md", "lld/02-functions.md", "lld/03-ownership.md", "lld/04-unions.md"]
---

## Change two fields

A function can take two writable inputs when the compiler can see they occupy different places. Different fields in the same record qualify.

```ts {file="transfer.ts" call='balances()' gives='"7 and 5"'}
function transfer(from: mut<int32>, to: mut<int32>, amount: int32): void {
    from -= amount;
    to += amount;
}

export function balances(): string {
    let funds = { cash: 10, bank: 2 };
    transfer(funds.cash, funds.bank, 3);
    return `${funds.cash} and ${funds.bank}`;
}
```

A field overlaps the whole record. If a call already takes the record for change, a second writable input cannot take the field.

```ts {file="overlap.ts" refused="ACCESS03"}
type Funds = { cash: int32, bank: int32 };
function spend(funds: mut<Funds>, amount: mut<int32>): void {
    funds.cash -= amount;
    amount = 0;
}

export function pay(): void {
    let funds = { cash: 10, bank: 2 };
    spend(funds, funds.bank);
}
```

```errors
spend(funds, funds.bank);
             ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away.
```

Pass just the two fields, as in `transfer`.

## Separate array positions

Two different known positions of one fixed array also qualify. For positions supplied at run time, use the collection's `exchange` operation.

```ts {file="indices.ts" call='seats()' gives='"9 2"'}
function exchange(a: mut<int32>, b: mut<int32>): void {
    const old = a;
    a = b;
    b = old;
}

export function seats(): string {
    let row = [2, 9];
    exchange(row[0], row[1]);
    return `${row[0]} ${row[1]}`;
}
```

```ts {file="dynamic.ts" call='seats(0,1)' gives='9'}
export function seats(a: uint32, b: uint32): int32 {
    let row = [2, 9];
    row.exchange(a, b);
    return row[0];
}
```

An index known to fit the array can still equal another index. Two different variable names alone prove nothing.

## Lend part of a writable input again

A borrow made through another borrow is a reborrow. The helper has access to the whole counter. While `total` has exclusive access to `sold`, the helper can still change `returned`.

```ts {file="reborrow.ts" call='sales()' gives='13'}
type Counter = { sold: int32, returned: int32 };

function update(counter: mut<Counter>): void {
    let total: mut<int32> = counter.sold;
    counter.returned += 1;
    total += 3;
    counter.sold -= counter.returned;
}

export function sales(): int32 {
    let counter = { sold: 11, returned: 0 };
    update(counter);
    return counter.sold;
}
```

The last change through `total` ends the restriction on `counter.sold`. A cleanup method that still needs the borrow would keep it live longer.

## Read while preparing a call

A later argument can read a place reserved for change. The read here copies a number before the call starts. It no longer needs the original place.

```ts {file="double.ts" call='points()' gives='16'}
function add(value: mut<int32>, extra: int32): void {
    value += extra;
}

export function points(): int32 {
    let score = 8;
    add(score, score);
    return score;
}
```

This also permits a call to use its receiver's current size. A change during argument evaluation would disturb the waiting operation.

```ts {file="twice.ts" refused="ACCESS03"}
export function repeat(): void {
    let values: int32[] = [5];
    values.add(values.pop() ?? 0);
}
```

```errors
values.add(values.pop() ?? 0);
           ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away. Get this value in a statement before, and put it into a const.
```

Complete the first change before the second one begins.

```ts {file="once.ts" call='repeat()' gives='5'}
export function repeat(): int32 {
    let values: int32[] = [5];
    const last = values.pop() ?? 0;
    values.add(last);
    return values[0];
}
```

The delay applies to a place such as a variable or a list element. If an earlier call supplies a writable borrow as its result, that borrow has already begun.

## Keep the storage type exact

An input declared `mut<int32 | null>` could store `null`. A plain integer variable has no room for that alternative.

```ts {file="storage.ts" refused="ACCESS02"}
function clear(value: mut<int32 | null>): void { value = null; }

export function reset(): void {
    let n: int32 = 3;
    clear(n);
}
```

```errors
clear(n);
      ^ ACCESS02 A mutable argument must match the storage type exactly.
```

Declare the variable with the union type. Once a test has selected the integer inside it, an operation may change that integer. A call that needs the whole union still receives the whole place.

```ts {file="payload.ts" call='number()' gives='4'}
function bump(value: mut<int32>): void { value++; }
function clear(value: mut<int32 | null>): void { value = null; }

function update(value: mut<int32 | null>): int32 {
    if (value === null) { return 0; }
    bump(value);
    const before = value;
    clear(value);
    return before;
}

export function number(): int32 {
    let value: int32 | null = 3;
    return update(value);
}
```

A borrow returned from a call can extend the restriction until its last use. See [returning a borrow](returns.md).

## Keep a selected alternative in place

Changing a union to `null` would remove the integer that `amount` borrows.

```ts {file="remove.ts" refused="LOAN02"}
function read(count: mut<int32 | null>): int32 {
    if (count === null) { return 0; }
    let amount: mut<int32> = count;
    count = null;
    return amount;
}
```

```errors
return amount;
       ^ LOAN02 This access conflicts with a loan that is still live.
```

Save the number first. Once the borrow ends the whole slot is available again.

```ts {file="save.ts" call='take()' gives='6'}
function read(count: mut<int32 | null>): int32 {
    if (count === null) { return 0; }
    let amount: mut<int32> = count;
    amount++;
    const saved: int32 = amount;
    count = null;
    return saved;
}

export function take(): int32 {
    let count: int32 | null = 5;
    return read(count);
}
```

A write through `amount` changes the integer in the caller's slot immediately. A later error cannot undo the change.
