---
title: "Capabilities as bounds"
description: "A capability describes an operation or permission the compiler can check for a type. Use it as a bound when the body needs that permission."
spec: ["OWNERSHIP.md", "GENERICS.md", "RESOURCES.md"]
---

## Ask to copy a value

`Clone` allows `value.clone()`. By default the compiler checks that the fields can be cloned. A class can also [define how it makes a clone](../ownership/copying.md#define-how-to-clone-a-value).

```ts {file="backup.ts" call='saved()' gives='6'}
import { Clone } from "lang:capabilities";

class Rate implements Clone {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
}

function backup<T extends Clone>(value: T): T {
    return value.clone();
}

export function saved(): int32 {
    let current = new Rate(6);
    const old = backup(current);
    current.cents = 10;
    return old.cents;
}
```

An unrestricted type parameter might be a list. A list cannot supply this capability.

```ts {file="list.ts" refused="BOUND01"}
import { Clone } from "lang:capabilities";

function backup<T extends Clone>(value: T): T {
    return value.clone();
}

export function count(): uint32 {
    const names: string[] = ["A"];
    const saved = backup(names);
    return saved.len();
}
```

```errors
const saved = backup(names);
                     ^ BOUND01 The supplied type does not meet its declared bound.
```

To keep both lists, [build a new list](../ownership/copying.md#build-a-fresh-list) from the elements.

## Allow an implicit copy

`Copy` also permits a copy in a value position without writing `clone`. This includes returning a field as an owned result.

```ts {file="pick.ts" call='price()' gives='80'}
import { Copy } from "lang:capabilities";

function first<T extends Copy>(items: T[]): T {
    return items[0];
}

export function price(): int32 {
    const prices: int32[] = [80, 95];
    return first(prices);
}
```

A type that only supports `Clone` still requires the explicit operation.

## Preserve a value that might need finishing

A type without a bound can have a [required finish operation](../errors/finish.md). The compiler checks this for the type that each use supplies. Discarding a number is valid. Discarding a transaction loses a value that somebody has to finish.

```ts {file="discard.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Transaction {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @finish commit(this: owned<Transaction>): void {}
}

function discard<T>(item: owned<T>): void {}

export function tidy(): void {
    discard(4);
    discard(new Transaction(7));
}
```

```errors
discard(new Transaction(7));
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Hand the value back, store it for the caller or give it to another owner. For a slot that must discard old contents a copy bound rules out types with a finish obligation.

```ts {file="slot.ts" call='last()' gives='12'}
import { Clone } from "lang:capabilities";

class Slot<T extends Clone> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
    set(this: mut<this>, next: owned<T>): void {
        this.value = move(next);
    }
}

export function last(): int32 {
    let slot = new Slot<int32>(9);
    slot.set(12);
    return slot.value;
}
```

## Require a present value

A bound of `NonNull` excludes `null` as a possible value of the type
argument. Fields can still hold `null`. This example accepts a row with
a missing title. Passing `Row | null` as the type argument would fail.

```ts {file="present.ts" call="hasRow()" gives="true"}
import { NonNull } from "lang:capabilities";

type Row = { title: string | null };

function present<T extends NonNull>(row: T): boolean {
    return true;
}

export function hasRow(): boolean {
    return present<Row>({ title: null });
}
```

## End a guard before waiting

A class marked `MustNotSuspend` cannot stay live across an `await` or
`yield`. A guard with a drop method stays live until the method runs.
Keep the guard in a helper that returns before the caller waits.

```ts {file="guard.ts" call="release()" gives="1"}
import { MustNotSuspend } from "lang:capabilities";
import { drop } from "lang:classes";

class Guard implements MustNotSuspend {
    @drop close(this: mut<Guard>): void { }
}

function guarded(): int32 {
    const guard = new Guard();
    return 1;
}

export function release(): int32 {
    return guarded();
}
```

## Transfer without copying

Use `owned<T>` to receive an owner and `move` to hand it on. No copy bound is needed. A read borrow gives no permission to take the original.

```ts {file="relay.ts" call='seats()' gives='3'}
function relay<T>(item: owned<T>): origins<T, item> {
    return move(item);
}

export function seats(): uint32 {
    const row: string[] = ["Ana", "Bo", "Kai"];
    const next = relay(move(row));
    return next.len();
}
```

## Require a plain representation

Use `T extends Plain` when the implementation stores values in a [device buffer](../gpu/buffers.md). Every bit pattern must represent a value. A fixed array of numbers is plain and still has one owner. A generic function that also needs to copy a value silently uses `T extends Plain & Copy`. See the [map example](../gpu/kernels.md#pass-a-function-through-a-wrapper).

## Pass a value to another thread

`Send` concerns moving to another thread. `Sync` concerns access from more than one thread.

```ts {file="send.ts" call='size()' gives='3'}
import { Send } from "lang:capabilities";

function pass<T extends Send>(value: owned<T>): T {
    return move(value);
}

export function size(): int32 {
    return pass(3);
}
```

The bound checks the type. This call runs on the current thread. The compiler derives the [thread permissions](../concurrency/threads.md) and checks actual stored fields. An interface cannot assert those permissions for its implementers.

## Require an arithmetic operation

Use `Add` when two inputs and their sum have the same type. Combine bounds with `&` when the function uses several operations.

```ts {file="calculate.ts" call='result()' gives='6'}
import {
    Add, Subtract, Multiply, Divide, Remainder,
} from "lang:capabilities";

function calculate<
    T extends Add & Subtract & Multiply & Divide & Remainder
>(x: T, y: T): T {
    return ((x + y) * y - x) / y % x;
}

export function result(): int32 {
    return calculate<int32>(8, 2);
}
```

When the inputs or result differ, give the right input and the result in that order. For example, `L extends Multiply<R, Out>` lets the body multiply an `L` by an `R` to get an `Out`. Either class can declare the [public static operator](../../language/GENERICS.md#operator-declaration). The bound gives no permission to copy either input.
