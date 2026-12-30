---
title: "Values as type parameters"
description: "A generic parameter can stand for a known integer, boolean, character or text. Use it when a value determines the type, such as the exact size of an array."
spec: ["GENERICS.md", "VALUES.md"]
---

## Choose an array size

Write `N extends comptime<uint32>` to give a name to a size. The argument `3` fixes the length before the function runs. The loop still executes every time the function is called.

```ts {file="row.ts" call='third()' gives='9'}
import { comptime } from "lang:comptime";

function filled<N extends comptime<uint32>>(value: int32): int32[N] {
    let result = new int32[N]();
    for (let i: uint32 = 0; i < N; i++) {
        result[i] = value;
    }
    return move(result);
}

export function third(): int32 {
    const row = filled<3>(9);
    return row[2];
}
```

## Infer a size from an input

An existing fixed array has a size in its type. That supplies `N` here. A list has no such size even when the caller just wrote its elements.

```ts {file="count.ts" call='count()' gives='4'}
import { comptime } from "lang:comptime";

function width<N extends comptime<uint32>>(row: int32[N]): uint32 {
    return N;
}

export function count(): uint32 {
    const values = [2, 4, 8, 16];
    return width(values);
}
```

## Require the same size twice

Use the same parameter on both inputs. A mismatch prevents the call before an index can go out of range.

```ts {file="pair.ts" refused="CALL06"}
import { comptime } from "lang:comptime";

function length<N extends comptime<uint32>>(
    a: int32[N],
    b: int32[N]
): uint32 {
    return N;
}

export function size(): uint32 {
    const left = [2, 4];
    const right = [3, 5, 6];
    return length(left, right);
}
```

```errors
return length(left, right);
                    ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other.
```

With matching lengths, one bound covers both rows throughout the calculation.

```ts {file="sum.ts" call='cost()' gives='550'}
import { comptime } from "lang:comptime";

function total<N extends comptime<uint32>>(
    units: int32[N],
    prices: int32[N]
): int32 {
    let sum = 0;
    for (let i: uint32 = 0; i < N; i++) {
        sum += units[i] * prices[i];
    }
    return sum;
}

export function cost(): int32 {
    return total([2, 1], [150, 250]);
}
```

## Calculate a closed size

Give the calculation a name to use it in a type or between angle brackets. A [constant](../compile-time/constants.md) can use a function call. A known integer fits whenever its value is in range, even if the constant has a different integer type.

```ts {file="packet.ts" call='capacity()' gives='12'}
import { comptime } from "lang:comptime";

const header: uint32 = 4;
const capacityInBytes: uint32 = header + 8;

class Packet<N extends comptime<uint32> = capacityInBytes> {
    capacity(): uint32 { return N; }
}

export function capacity(): uint32 {
    return new Packet().capacity();
}
```

Inside a generic body, `const size = N * 2;` can supply both `int32[size]` and `Index<size>`. The same calculation written twice denotes one size, so `N * 2` fits `N * 2`. The compiler does not apply algebra. `N + 1` and `1 + N` are two sizes while the body is checked. A local size cannot appear in a result type that leaves the body. When the caller supplies `N`, the compiler [works out the value](../compile-time/static.md) for that application.

## Supply a signed offset

An integer argument can have a minus sign if the declared type admits the value. The hour here stays within the same day.

```ts {file="offset.ts" call='local()' gives='7'}
import { comptime } from "lang:comptime";

function adjust<Offset extends comptime<int32>>(hour: int32): int32 {
    return hour + Offset;
}

export function local(): int32 {
    return adjust<-5>(12);
}
```

## Use a text to tell types apart

A text or a character can be an argument too. Here the unit belongs to the type, so metres and feet cannot be mixed. The text costs nothing at run time.

```ts {file="unit.ts" call='total()' gives='7'}
import { comptime } from "lang:comptime";

class Length<Unit extends comptime<string>> {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
    plus(other: Length<Unit>): Length<Unit> {
        return new Length<Unit>(this.n + other.n);
    }
}

export function total(): int32 {
    const a = new Length<"m">(3);
    const b = new Length<"m">(4);
    return a.plus(b).n;
}
```

```ts {file="mixed.ts" refused="CALL03"}
import { comptime } from "lang:comptime";

class Length<Unit extends comptime<string>> {
    plus(other: Length<Unit>): void { }
}

export function total(): void {
    const metres = new Length<"m">();
    metres.plus(new Length<"ft">());
}
```

## Check a position for each size

A body may use a constant position before the compiler knows the length. Each call must supply a size that admits the position.

```ts {file="short.ts" refused="INDEX01"}
import { comptime } from "lang:comptime";

function second<N extends comptime<uint32>>(row: int32[N]): int32 {
    return row[1];
}

export function ticket(): int32 { return second([4]); }
```

```errors
return row[1];
           ^ INDEX01 expected 1 found 1 The index is outside the collection bounds.
```

Supply at least two elements when the calculation needs the second one.

```ts {file="two-seats.ts" call='ticket()' gives='8'}
import { comptime } from "lang:comptime";

function second<N extends comptime<uint32>>(row: int32[N]): int32 {
    return row[1];
}

export function ticket(): int32 { return second([4, 8]); }
```

## Select a flag

Fixed-width integers and booleans can supply static values. A flag can choose a calculation without becoming a regular input.

```ts {file="flag.ts" call='label()' gives='"kg"'}
import { comptime } from "lang:comptime";

function unit<Metric extends comptime<boolean>>(): string {
    return Metric ? "kg" : "lb";
}

export function label(): string {
    return unit<true>();
}
```

An ordinary parameter keeps its run-time meaning even when the argument was a literal. See [inputs known at compile time](../compile-time/static.md).

## Read a grid with known dimensions

An image has a row count and a column count. Keeping them separate in the type lets the loop use each for the right index. This calculation counts the bright pixels in a small image.

```ts {file="image.ts" call="count()" gives="3"}
import { comptime } from "lang:comptime";

function bright<
    Rows extends comptime<uint32>,
    Columns extends comptime<uint32>
>(
    pixels: uint8[Rows][Columns],
    limit: uint8
): uint32 {
    let count: uint32 = 0;
    for (let y: uint32 = 0; y < Rows; y++) {
        for (let x: uint32 = 0; x < Columns; x++) {
            if (pixels[y][x] >= limit) {
                count++;
            }
        }
    }
    return count;
}

export function count(): uint32 {
    const image: uint8[2][3] = [
        [10, 80, 90],
        [75, 20, 30]
    ];
    return bright(image, 70);
}
```
