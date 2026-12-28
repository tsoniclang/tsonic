---
title: "Generic interfaces"
description: "Give an interface a type parameter when its operation stays the same and the data changes. Supply the argument on the class that implements it."
spec: ["GENERICS.md", "lld/05-generics.md", "OWNERSHIP.md"]
---

## Fix the result type

The result of `read` in `Sensor<int32>` must be an `int32`. A different class could implement `Sensor<string>` for status text.

```ts {file="sensor.ts" call='temperature()' gives='23'}
interface Sensor<T> { read(): T; }

class Thermometer implements Sensor<int32> {
    read(): int32 { return 23; }
}

function degrees(sensor: Sensor<int32>): int32 {
    return sensor.read();
}

export function temperature(): int32 {
    return degrees(new Thermometer());
}
```

The type argument belongs to the whole interface. It is fixed each time a value is viewed through that interface.

## Use a type parameter from the caller

A function can name the type it gets back. The compiler can find `T` in the class's [declared claim](../generics/claims.md).

```ts {file="caption.ts" call='caption()' gives='"open"'}
interface Sensor<T> { read(): T; }
class Door implements Sensor<string> {
    read(): string { return "open"; }
}

function sample<T>(sensor: Sensor<T>): T {
    return sensor.read();
}

export function caption(): string {
    return sample(new Door());
}
```

## Keep the concrete class

A bound requires the same methods while keeping the caller's type. Here `station` still has type `S`. The bound gives permission to call `read`.

```ts {file="bound.ts" call='ready()' gives='true'}
interface Sensor<T> { read(): T; }
class Switch implements Sensor<boolean> {
    read(): boolean { return true; }
}

function running<S extends Sensor<boolean>>(station: S): boolean {
    return station.read();
}

export function ready(): boolean {
    return running(new Switch());
}
```

## Use a method with its own type parameter

A method can let the caller choose a type afresh at each call. That makes the interface suitable as a bound. It cannot be stored as an interface value because a single fixed signature would lose those choices.

```ts {file="method.ts" call='priority()' gives='4'}
import { Copy } from "lang:capabilities";

interface Pick {
    first<T extends Copy>(
        left: T,
        right: T
    ): origins<T, left>;
}

class Earlier implements Pick {
    first<T extends Copy>(a: T, b: T): origins<T, a> {
        return a;
    }
}

function select<P extends Pick>(pick: P): int32 {
    return pick.first(4, 8);
}

export function priority(): int32 {
    return select(new Earlier());
}
```

The result names its first input as its [origin](../ownership/origins.md). Even a type that allows an implicit copy can carry a borrow. The implementation uses a shorter name for the same input.

## Require the same class twice

An input of type `this` means the same concrete class as the receiver. Two independently hidden values might have different classes. Keep this interface as a bound too.

```ts {file="same.ts" call='matching()' gives='true'}
interface Matching { matches(other: this): boolean; }

class Zone implements Matching {
    code: int32;
    constructor(code: int32) { this.code = code; }
    matches(other: Zone): boolean { return this.code === other.code; }
}

function equal<T extends Matching>(first: T, second: T): boolean {
    return first.matches(second);
}

export function matching(): boolean {
    return equal(new Zone(5), new Zone(5));
}
```

The same restriction applies to a result of type `this`. A receiver such as `this: mut<this>` and a borrow whose origin is `this` are allowed on an [interface value](interface-values.md).
