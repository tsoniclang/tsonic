---
title: "Naming the source of a borrow"
description: "An origin names an input whose storage must remain available while a result is in use. The function signature tells callers which inputs the result can depend on."
spec: ["OWNERSHIP.md", "lld/01-source-to-signatures.md", "lld/03-ownership.md"]
---

## Identify the source

The second argument below gives a position. The borrow comes from the first argument, named after the comma in the result.

```ts {file="at.ts" call='price()' gives='25'}
function at(prices: int32[], index: uint32): borrow<int32, prices> {
    return prices[index];
}

export function price(): int32 {
    const prices: int32[] = [10, 25];
    return at(prices, 1);
}
```

A number, boolean or string that is only read drops out of consideration when another input is eligible. When those are the only inputs, they count. A method includes its receiver, named `this`.

## Decide between two inputs

The compiler uses the signature to work out the source. It does not inspect the body to guess which input supplies the result.

```ts {file="which.ts" refused="ORIGIN01"}
function lower(a: int32, b: int32): borrow<int32> {
    if (a < b) { return a; }
    return b;
}
```

```errors
function lower(a: int32, b: int32): borrow<int32> {
                                    ^ ORIGIN01 It has to be clear from which input something borrowed comes. It can come from more than one input. Write origins<T, a | b>, or borrow<T, a> and mut<T, a>, with the names of the inputs that it comes from.
```

Write `a | b` when either can supply the borrow. Here the returned place can also be changed.

```ts {file="low.ts" call='prices()' gives='"8 7"'}
function lower(a: mut<int32>, b: mut<int32>): mut<int32, a | b> {
    if (a < b) { return a; }
    return b;
}

export function prices(): string {
    let first = 8;
    let second = 5;
    let selected = lower(first, second);
    selected += 2;
    return `${first} ${second}`;
}
```

Both inputs remain exclusively borrowed until the last use of `selected`. The compiler cannot release one just because you know which is smaller.

## Return a value with no loans

A logger can take a name and return a function that needs nothing from
the caller. Write `never` as the source to promise that the result holds
no loan, including in its captures.

```ts {file="log.ts" call='message()' gives='"ready"'}
function log(name: string): origins<() => string, never> {
    return () => "ready";
}

export function message(): string {
    const read = log("worker");
    return read();
}
```

The same promise on a field applies to its initial value and every
later assignment. A borrowed value always has a source, so `never`
cannot be the source of `borrow` or `mut`.

## Keep every promise

A signature naming only the first input must return a place from the first input on every path.

```ts {file="promise.ts" refused="ORIGIN02"}
function choose(first: int32, second: int32): borrow<int32, first> {
    return second;
}
```

```errors
return second;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

Return `first`, or name `second` as the origin. A consumed owner cannot lend its own storage after the call.

## Borrow from a method receiver

A method can name `this` explicitly. A single eligible source would also allow the shorter result `borrow<int32>`.

```ts {file="method.ts" call='temperature()' gives='19'}
class Meter {
    value: int32;
    constructor(value: int32) { this.value = value; }
    reading(): borrow<int32, this> { return this.value; }
}

export function temperature(): int32 {
    const meter = new Meter(19);
    return meter.reading();
}
```

## Describe a result with more than one borrow

Use `origins` when the returned value carries borrows inside its fields. The map below names the input behind each end of the interval.

```ts {file="interval.ts" call='distance()' gives='6'}
class Interval {
    low: borrow<int32, start>;
    high: borrow<int32, end>;
    constructor(start: int32, end: int32) {
        this.low = start;
        this.high = end;
    }
}

function bounds(
    a: int32,
    b: int32
): origins<Interval, { low: a; high: b }> {
    return new Interval(a, b);
}

export function distance(): int32 {
    const first = 4;
    const last = 10;
    const span = bounds(first, last);
    return span.high - span.low;
}
```

Moving the result preserves each dependency. When an input type is still a type parameter, the compiler counts it as a possible source even if a later call chooses a number.

## Follow a borrow through a record

A weather report wraps a range. The map follows the same field names as the result. An accidental reversal of the two numbers would break both promises.

```ts {file="reversed.ts" refused="ORIGIN02"}
class Range {
    low: borrow<int32, start>;
    high: borrow<int32, end>;
    constructor(start: int32, end: int32) {
        this.low = start;
        this.high = end;
    }
}
type Reading = { limits: Range };

function report(
    a: int32,
    b: int32
): origins<Reading, { limits: { low: a; high: b } }> {
    return { limits: new Range(b, a) };
}
```

```errors
return { limits: new Range(b, a) };
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

Pass the inputs in the order the result promises.

```ts {file="range.ts" call='width()' gives='6'}
class Range {
    low: borrow<int32, start>;
    high: borrow<int32, end>;
    constructor(start: int32, end: int32) {
        this.low = start;
        this.high = end;
    }
}

type Reading = { limits: Range };

function report(
    a: int32,
    b: int32
): origins<Reading, { limits: { low: a; high: b } }> {
    return { limits: new Range(a, b) };
}

export function width(): int32 {
    const left = 4;
    const right = 10;
    const reading = report(left, right);
    return reading.limits.high - reading.limits.low;
}
```

When an entire field comes from one input unchanged, the input name can cover that part of the map. For a fixed array or union include all the sources that any position or alternative can need.
