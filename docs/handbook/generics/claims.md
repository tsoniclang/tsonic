---
title: "Finding types from results and claims"
description: "The result of a callback can supply a missing type. A class can also supply one through a claim, the interface application it names after `implements`."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/20-records-and-patterns.md"]
---

## Read the result of an arrow

The first input determines `T`. That gives the arrow a parameter type. The body can then tell the compiler what `R` should be.

```ts {file="convert.ts" call='code()' gives='"A9"'}
function convert<T, R>(item: T, read: (item: T) => R): origins<R, item | read> {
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

Write the intended argument. Equal claims count once after their type arguments have been filled in.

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

A claim can also name a [static argument](values.md) or a [type constructor](type-constructors.md) directly. The compiler never has to invert a calculation to find them.
