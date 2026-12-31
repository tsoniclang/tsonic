---
title: "Requirements without an object"
description: "An interface can require a static method or an operator. A generic function can then make a first value or read an element without knowing the class."
spec: ["GENERICS.md"]
---

## Require a static method

Write `this: void` as the first input of the requirement. It says that the method belongs to the class and needs no object. The result `this` is the class that implements the interface.

```ts {file="zero.ts" call='sum()' gives='90'}
import { operators } from "lang:arithmetic";
import { Add } from "lang:capabilities";

interface Zero { zero(this: void): this; }

class Money implements Zero, Add {
    readonly cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static zero(): Money { return new Money(0); }
    static [operators.add](a: Money, b: Money): Money {
        return new Money(a.cents + b.cents);
    }
}

function total<T extends Zero & Add>(items: T[]): T {
    let sum = T.zero();
    for (const item of items) { sum = sum + item; }
    return move(sum);
}

export function sum(): int32 {
    return total([new Money(40), new Money(50)]).cents;
}
```

`T.zero()` becomes a direct call of `Money.zero()`. An empty list gives a sum of zero too, because the function no longer needs a first element.

An ordinary method of an object cannot take its place.

```ts {file="instance.ts" refused="IMPL02"}
interface Zero { zero(this: void): this; }
class Money implements Zero {
    zero(): Money { return new Money(); }
}
```

## Require an operator

An interface can ask for the brackets of a class. An interface that consists only of operators needs no `implements`. The public operator is enough.

```ts {file="index.ts" call='second()' gives='8'}
import { operators } from "lang:arithmetic";

interface Readable<T> { [operators.index](at: uint32): borrow<T, this>; }

class Row {
    private cells: int32[];
    constructor(cells: owned<int32[]>) { this.cells = move(cells); }
    [operators.index](at: uint32): borrow<int32, this> {
        return this.cells[at];
    }
}

function read<R extends Readable<int32>>(row: R, at: uint32): int32 {
    return row[at];
}

export function second(): int32 { return read(new Row([4, 8]), 1); }
```

As soon as the interface also names an ordinary method, the class has to write `implements`.

## Call a static method of a type constructor

A container can require a way to be made from one item. Here `F` stands for the container and `F.pure` makes it.

```ts {file="pure.ts" call='value()' gives='6'}
import { typefn } from "lang:comptime";

interface Pure<F extends typefn<1>, T> {
    pure<U>(this: void, item: owned<U>): F<U>;
}

class Box<T> implements Pure<Box, T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
    static pure<U>(item: owned<U>): Box<U> {
        return new Box<U>(move(item));
    }
}

function wrap<F extends typefn<[T: _], Pure<F, T>>>(n: int32): F<int32> {
    return F.pure(n);
}

export function value(): int32 { return wrap<Box>(6).item; }
```

The second argument of `typefn` is a condition on every result of `F`. The method must be the same one for every item type.

## Use it as a bound only

A value that hides its class cannot answer a requirement without an object. Such an interface is therefore not available as the type of a value.

```ts {file="value.ts" refused="SIG05"}
interface Zero { zero(this: void): this; }
function show(item: Zero): void { }
```

Write `T extends Zero` instead.
