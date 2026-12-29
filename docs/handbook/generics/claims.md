---
title: "Finding types from results and claims"
description: "The result of a callback can supply a missing type. A class can also supply one through a claim, the interface application it names after `implements`."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/20-records-and-patterns.md"]
---

## Read the result of an arrow

The first input determines `T`. That gives the arrow a parameter type. The body can then tell the compiler what `R` should be.

```ts {file="convert.ts" call='code()' gives='"A9"'}
function convert<T, R>(
    item: T,
    read: (item: T) => R
): origins<R, item | read> {
    return read(item);
}

export function code(): string {
    const row = { id: "A9", count: 4 };
    return convert(row, entry => entry.id);
}
```

An arrow whose input and result are both unknown cannot get its input type from its own body. Annotate the parameter or provide a type argument. Two arrows that require each other's result have the same problem.

## Read an interface application

The class names `Source<int32>`. When a function wants `Source<T>`, this declaration can supply `int32` for `T`.

```ts {file="source.ts" call='number()' gives='27'}
interface Source<T> { read(): T; }
class Thermometer implements Source<int32> {
    read(): int32 { return 27; }
}

function sample<T>(source: Source<T>): T { return source.read(); }

export function number(): int32 {
    return sample(new Thermometer());
}
```

An interface value supplies its own type arguments. A class with the same method but no claim supplies none.

## Find a claim inside a union

The argument can still identify `T` when the function also accepts absence. A bare `null` would need the caller to supply the type.

```ts {file="maybe.ts" call='label()' gives='"ready"'}
interface Source<T> { next(): T; }
class Queue implements Source<string> {
    next(): string { return "ready"; }
}

function read<T>(source: Source<T> | null): origins<T | null, source> {
    if (source === null) { return null; }
    return source.next();
}

export function label(): string { return read(new Queue()) ?? "empty"; }
```

## Read a bound after finding the class

The compiler first finds `S` from the argument. It can then look at the claim of that class to find the missing `T` in the bound.

```ts {file="bound.ts" call='status()' gives='"open"'}
interface Source<T> { read(): T; }
class Gate implements Source<string> {
    read(): string { return "open"; }
}

function sample<T, S extends Source<T>>(source: S): T {
    return source.read();
}

export function status(): string { return sample(new Gate()); }
```

## Choose among several claims

An interface can identify a unit even if none of its methods returns that unit's type. A class with two different claims cannot decide which unit the caller meant.

```ts {file="many.ts" refused="CALL06"}
interface Unit<T> { count(): int32; }
class Batch implements Unit<int32>, Unit<string> {
    count(): int32 { return 12; }
}

function size<T>(batch: Unit<T>): int32 { return batch.count(); }

export function items(): int32 { return size(new Batch()); }
```

```errors
export function items(): int32 { return size(new Batch()); }
                                        ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other. Several claims are possible. Write the type arguments in the call, as in make<int32>().
```

An additional argument can identify a single matching claim. When several remain, write the intended type argument. Equal claims count once after their type arguments have been filled in.

```ts {file="one.ts" call='items()' gives='12'}
interface Unit<T> { count(): int32; }
class Batch implements Unit<int32>, Unit<string> {
    count(): int32 { return 12; }
}

function size<T>(batch: Unit<T>): int32 { return batch.count(); }

export function items(): int32 { return size<string>(new Batch()); }
```

## Keep a choice that already works

The compiler tries calls without reading claims first. Only when no candidate fits does it try again with claims. A claim never breaks an existing tie. Functions with [remaining inputs](../functions/rest.md) get their own two attempts after ordinary functions.

```ts {file="choose.ts" call='chosen()' gives='"direct"'}
interface Source<T> { read(): T; }
class Meter implements Source<int32> {
    read(): int32 { return 3; }
}

function describe(meter: Meter): string { return "direct"; }
function describe<T>(source: Source<T>): string { return "claim"; }

export function chosen(): string { return describe(new Meter()); }
```

## Read a size from a declaration

A claim can also name a [static argument](values.md) or a [type constructor](type-constructors.md) directly. The compiler never has to invert a calculation to find them.

```ts {file="size.ts" call='sides()' gives='3'}
import { comptime } from "lang:comptime";

interface Sized<N extends comptime<uint32>> { name(): string; }

class Triangle implements Sized<3> {
    name(): string { return "triangle"; }
}

function count<N extends comptime<uint32>>(shape: Sized<N>): uint32 {
    return N;
}

export function sides(): uint32 { return count(new Triangle()); }
```

## Find a type constructor in a claim

Here the claim names `Box` directly. It gives `F` without asking the compiler to work backwards from a field of type `Box<int32>`.

```ts {file="maker.ts" call='label()' gives='"box"'}
import { typefn } from "lang:comptime";

type Box<T> = { item: T };
interface Maker<F extends typefn<1>> { name(): string; }

class Factory implements Maker<Box> {
    name(): string { return "box"; }
}

function read<F extends typefn<1>>(maker: Maker<F>): string {
    return maker.name();
}

export function label(): string { return read(new Factory()); }
```
