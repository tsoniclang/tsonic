---
title: "Types that depend on a condition"
description: "A conditional alias chooses a type by a condition. With `infer` it can also name a part of the type that it examines."
spec: ["GENERICS.md"]
---

## Take the item out of a container

Write the condition before the question mark. `infer T` gives a name to the part at that position. The name is available in the first result.

```ts {file="item.ts" call='price()' gives='80'}
class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

type Item<X> = X extends Box<infer T> ? T : X;

export function price(): int32 {
    const boxed = new Box<int32>(70);
    const inside: Item<Box<int32>> = boxed.item;
    const plain: Item<int32> = 10;
    return inside + plain;
}
```

`Item<Box<int32>>` and `Item<int32>` are both `int32`. The choice is made while the program is compiled, so nothing remains of it at run time.

## Repeat until nothing matches

An alias can use itself in a result. This one removes any number of boxes.

```ts {file="deep.ts" call='depth()' gives='5'}
class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

type Inside<X> = X extends Box<infer T> ? Inside<T> : X;

export function depth(): int32 {
    const nested = new Box<Box<int32>>(new Box<int32>(5));
    const value: Inside<Box<Box<int32>>> = nested.item.item;
    return value;
}
```

Each step has to come closer to an end. An alias that asks for itself with the same type is refused.

```ts {file="cycle.ts" refused="BIND03"}
import { Copy } from "lang:capabilities";

type Loop<X> = X extends Copy ? Loop<X> : X;
type Never = Loop<int32>;
```

## Read the result type of a class

A parameter marked `out` in an interface is determined by the class. A conditional alias can then ask a class which item it gives.

```ts {file="source.ts" call='first()' gives='"tea"'}
interface Source<out T> { next(): T; }

class Shelf implements Source<string> {
    next(): string { return "tea"; }
}

type ItemOf<S> = S extends Source<infer T> ? T : never;

export function first(): string {
    const name: ItemOf<Shelf> = new Shelf().next();
    return name;
}
```

A class can implement `Source` once. A second claim with another item would leave two answers and is refused at its declaration.

```ts {file="twice.ts" refused="IMPL02"}
interface Named<out T> { name(): string; }
class Shelf implements Named<string>, Named<int32> {
    name(): string { return "shelf"; }
}
```

## Remove the missing value

`WithoutNull` is part of the common library and needs no import.

```ts {file="present.ts" call='length()' gives='3'}
type Name = string | null;

function lengthOf(name: WithoutNull<Name>): uint32 {
    return name.byteCount();
}

export function length(): uint32 { return lengthOf("tea"); }
```

`WithoutNull<string | null>` is `string`. A type that has no `null` stays as it is.

## Choose a class by a condition

Both results have to be correct types under what is known there. In the first one `X` can be added.

```ts {file="choose.ts" call='names()' gives='"sum list"'}
import { Add } from "lang:capabilities";

class Sum<X extends Add> { name(): string { return "sum"; } }
class Listed<X> { name(): string { return "list"; } }

type Report<X> = X extends Add ? Sum<X> : Listed<X>;

export function names(): string {
    const a: Report<int32> = new Sum<int32>();
    const b: Report<boolean> = new Listed<boolean>();
    return `${a.name()} ${b.name()}`;
}
```

A union is examined as a whole. The alias does not repeat the question for each alternative, as TypeScript does.
