---
title: "Reading, changing and taking"
description: "A parameter tells the caller whether a function reads a value, changes it or takes ownership. Choose the least access the operation needs."
spec: ["OWNERSHIP.md", "LANGUAGE.md"]
---

## Read an input

Write just the type when the function only reads. Here the caller keeps the list and uses it again.

```ts {file="read.ts" call='total()' gives='6'}
function first(items: int32[]): int32 {
    return items[0];
}

export function total(): int32 {
    const items: int32[] = [2, 4];
    return first(items) + items[1];
}
```

A read input gets a copy if its type permits implicit copying. Otherwise the caller lends the value. The function can only read the input in either case. A result that borrows from the input keeps the source on loan even for a number.

## Change a caller's value

Write `mut<T>` for exclusive access to a writable place. A place is a variable, field or element that can hold a value. The call needs no special mark.

```ts {file="add.ts" call='balance()' gives='125'}
function deposit(balance: mut<int32>, cents: int32): void {
    balance += cents;
}

export function balance(): int32 {
    let current = 100;
    deposit(current, 25);
    return current;
}
```

A `const` binding cannot supply that access.

```ts {file="constant.ts" refused="ACCESS01"}
function deposit(balance: mut<int32>, cents: int32): void {
    balance += cents;
}

export function balance(): int32 {
    const current = 100;
    deposit(current, 25);
    return current;
}
```

```errors
deposit(current, 25);
        ^ ACCESS01 This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Use `let` when the caller should see the change. A writable input must still hold a value on return or failure. Use [replace](replace.md) to take the old value and put another in its place.

## Take ownership

Write `owned<T>` when the function needs an owner. It can modify, store, return or release the value. A new list can go straight into the call. A temporary that only lends its contents lasts through the expression and cannot support a later borrow. An existing list needs a transfer.

```ts {file="named.ts" refused="BODY04"}
function close(queue: owned<string[]>): uint32 {
    return queue.len();
}

export function count(): uint32 {
    const queue: string[] = ["Lee", "Kim"];
    return close(queue);
}
```

```errors
return close(queue);
             ^ BODY04 expected Copy found string[] This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

The list cannot be copied. Write `move` to give it to `close`. A mutable name left empty after a move can receive another list.

```ts {file="take.ts" call='count()' gives='3'}
function close(queue: owned<string[]>): uint32 {
    return queue.len();
}

export function count(): uint32 {
    let queue: string[] = ["Lee", "Kim"];
    const first = close(move(queue));
    queue = ["Ava"];
    return first + close(move(queue));
}
```

Even for a number, an explicit `move` consumes the original. A plain number passed to an owned input is copied instead.

The [form in the generated code](../reference/generated-code.md) of these three kinds of input is listed for each target.

## Return an owner

Write the result type alone. `owned<T>` is for a parameter or receiver. Nesting access modes cannot increase the permission at a call. An ordinary result gives the caller ownership. A named local of a type without implicit copying needs `move` when returned.

```ts {file="collect.ts" call='count()' gives='2'}
function pending(): string[] {
    let names: string[] = [];
    names.push("Kai");
    names.push("Jo");
    return move(names);
}

export function count(): uint32 {
    const batch = pending();
    return batch.len();
}
```

To return access to a caller's place instead, use a [borrowed result](returns.md).

## Run a packing desk

The desk checks how many parcels are waiting, adds an order to the existing queue and then hands the whole batch to dispatch. The three functions give the list three different roles.

```ts {file="desk.ts" call='run()' gives='"1 waiting, 2 sent, 1 waiting"'}
type Parcel = { code: string, kg: int32 };

function waiting(queue: Parcel[]): uint32 {
    return queue.len();
}

function accept(queue: mut<Parcel[]>, parcel: Parcel): void {
    queue.push(parcel);
}

function dispatch(queue: owned<Parcel[]>): uint32 {
    let sent: uint32 = 0;
    for (const parcel of queue) {
        if (parcel.kg > 0) { sent++; }
    }
    return sent;
}

export function run(): string {
    let queue: Parcel[] = [{ code: "A", kg: 3 }];
    const before = waiting(queue);
    accept(queue, { code: "B", kg: 2 });
    const sent = dispatch(move(queue));
    queue = [];
    accept(queue, { code: "C", kg: 4 });
    return `${before} waiting, ${sent} sent, ${waiting(queue)} waiting`;
}
```

The desk can reuse the name `queue` because it sets a new value before the next call to `accept`.
