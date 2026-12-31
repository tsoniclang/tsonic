---
title: "Conditions and alternatives"
description: "A bound is a condition on a type. Join conditions with `&` or a vertical bar, name them, pass them on and test them inside a function."
spec: ["GENERICS.md"]
---

Use [where](where.md) when a function must check a static value or a description of a type. Use the bounds below to grant operations to the body.

## Accept one of several classes

A vertical bar in a bound means that one of the alternatives must hold. The caller gives a circle or a square, and the function keeps that exact type.

```ts {file="either.ts" call='sides()' gives='"0 4"'}
class Circle {
    readonly sides: int32;
    constructor() { this.sides = 0; }
}
class Square {
    readonly sides: int32;
    constructor() { this.sides = 4; }
}

function sidesOf<T extends Circle | Square>(shape: T): int32 {
    return shape.sides;
}

export function sides(): string {
    return `${sidesOf(new Circle())} ${sidesOf(new Square())}`;
}
```

The body may use only what every alternative provides. Both classes have the public field `sides`. A stored union `Circle | Square` is a different type and does not meet this bound.

```ts {file="stored.ts" refused="BOUND01"}
class Circle {}
class Square {}
type Either<T extends Circle | Square> = T;
type Both = Either<Circle | Square>;
```

## Name a condition

An alias can hold a condition. Here `Amount` asks for addition and for copying.

```ts {file="named.ts" call='sum()' gives='60'}
import { Add, Copy } from "lang:capabilities";

type Amount = Add & Copy;

function total<T extends Amount>(items: T[], zero: T): T {
    let sum = zero;
    for (const item of items) { sum = sum + item; }
    return sum;
}

export function sum(): int32 { return total([10, 20, 30], 0); }
```

A name for a condition is not a type for values. A field or a variable cannot have the type `Amount`.

```ts {file="field.ts" refused="KIND01"}
import { Add, Copy } from "lang:capabilities";

type Amount = Add & Copy;
type Row = { price: Amount };
```

## Say that two types are equal

A bound that names an ordinary type asks for exactly that type. The bound on `V` here says which vector is meant and also asks for its addition.

```ts {file="equal.ts" call='joined()' gives='7'}
import { operators } from "lang:arithmetic";
import { Add } from "lang:capabilities";

class Vec<T extends int32 | float64> implements Add {
    readonly x: T;
    constructor(x: T) { this.x = x; }
    static [operators.add]<U extends int32 | float64>(
        a: Vec<U>, b: Vec<U>
    ): Vec<U> {
        return new Vec<U>(a.x + b.x);
    }
}

function join<T extends int32 | float64, V extends Vec<T> & Add>(
    a: V, b: V
): V {
    return a + b;
}

export function joined(): int32 {
    return join<int32>(new Vec<int32>(3), new Vec<int32>(4)).x;
}
```

The call writes only `int32`. The equality supplies `Vec<int32>` for `V`.

## Take a condition as an argument

Write `extends condition` for a parameter that stands for a condition. This container keeps values of any type that meets the condition its user chose.

```ts {file="chosen.ts" call='size()' gives='2'}
import { Copy } from "lang:capabilities";
import { condition } from "lang:comptime";

class Pool<P extends condition, T extends P> {
    items: T[];
    constructor() { this.items = []; }
    add(this: mut<Pool<P, T>>, item: owned<T>): void {
        this.items.push(move(item));
    }
    size(): uint32 { return this.items.len(); }
}

export function size(): uint32 {
    let pool = new Pool<Copy, int32>();
    pool.add(4);
    pool.add(5);
    return pool.size();
}
```

Inside `Pool` nothing is known about `P`. The class can pass the requirement on but cannot call a method because of it.

## Test a condition inside a function

`has` answers a condition for a value. In the first branch the function may use what the condition grants for that value.

```ts {file="test.ts" call='both()' gives='"copied kept"'}
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { has } from "lang:comptime";

class Ticket {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Ticket>): void { }
}

function describe<T>(item: T): string {
    if (has<Clone>(item)) {
        const second = item.clone();
        return "copied";
    }
    return "kept";
}

export function both(): string {
    const ticket = new Ticket(1);
    return describe(4) + " " + describe(ticket);
}
```

Each type gets its own answer while the program is compiled. For a stored union the test looks at the alternative that the value has. If the bound already grants the condition, the test is refused because its answer cannot vary.

```ts {file="known.ts" refused="SHAPE01"}
import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function copies<T extends Clone>(item: T): boolean {
    return has<Clone>(item);
}
```

Use `is<Circle>(shape)` to ask for one particular class. `has` takes conditions such as interfaces, capabilities and public fields.
