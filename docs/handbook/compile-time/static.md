---
title: "Inputs known at compile time"
description: "Some operations need a value before the program starts. A known scalar, a static parameter and a required calculation can each supply one."
spec: ["GENERICS.md", "VALUES.md"]
---

## Use an immutable local

A local initialized from known numbers and built-in operations can give a fixed position. The compiler rejects a position it knows is outside the array.

```ts {file="position.ts" refused="INDEX01"}
export function quota(): int32 {
    const row = [4, 6, 8];
    const end: uint32 = 1 + 2;
    return row[end];
}
```

```errors
return row[end];
           ^ INDEX01 expected 3 found 3 The index is outside the collection bounds.
```

The last position in this row is two. A checked conversion or another immutable scalar can be part of the calculation.

```ts {file="last.ts" call='quota()' gives='8'}
export function quota(): int32 {
    const row = [4, 6, 8];
    const size: uint32 = 3;
    const last = size - 1;
    return row[last];
}
```

## Ask for a size

An array size or a static argument asks for its value at compile time. You can leave out `comptime`. The call that gives `count` its value runs once while the compiler works. Every read of `count` uses the answer.

```ts {file="call.ts" call='seats()' gives='8'}
import { comptime } from "lang:comptime";

function twice(n: int32): int32 { return n * 2; }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function seats(): uint32 {
    const count = twice(4);
    return size<count>();
}
```

Here `count` is an `int32`. Its value fits `uint32`, the type that `size` requires. A negative answer would be an error. The rule also works for module constants. Ordinary assignments and calls still have their usual types.

In a construction you can write the calculation between the brackets. A type or a static argument needs a literal, a name or a call of a generic function without ordinary inputs. You can use a field of a constant, such as `int32[page.w]`.

```ts {file="joined.ts" call='width()' gives='5'}
import { comptime } from "lang:comptime";

function sum<
    A extends comptime<uint32>, B extends comptime<uint32>
>(): uint32 {
    return A + B;
}

type Joined<
    A extends comptime<uint32>, B extends comptime<uint32>
> = int32[sum<A, B>];

export function width(): uint32 {
    const row: Joined<2, 3> = [1, 2, 3, 4, 5];
    let count: uint32 = 0;
    for (const item of row) { count += 1; }
    return count;
}
```

```ts {file="rows.ts" call='width()' gives='8'}
import { comptime } from "lang:comptime";

function twice(n: uint32): uint32 { return n * 2; }

function columns<N extends comptime<uint32>>(): uint32 {
    const row = new int32[twice(N)]();
    let count: uint32 = 0;
    for (const item of row) { count += 1; }
    return count;
}

export function width(): uint32 { return columns<4>(); }
```

Size expressions use the arithmetic of their type. When `N` is zero, the compiler rejects `N - 1` on `uint32`, even in an untaken arm. To keep the size at zero in that case, select the amount to subtract first, as in `new int32[N - (N === 0 ? 0 : 1)]()`.

A function call used only as an ordinary index or shift count still runs with the program. Write [comptime](comptime.md) there to require an answer earlier.

## Choose a value

The compiler checks both branches and evaluates the one that the condition selects. The following size is four. The call that throws is never reached.

```ts {file="selected.ts" call='seats()' gives='4'}
import { comptime } from "lang:comptime";

function capacity(): uint32 { throw new Error("No room"); }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function seats(): uint32 {
    const count: uint32 = true ? 4 : capacity();
    return size<count>();
}
```

## Evaluate separately for each size

A [static parameter](../generics/values.md) becomes known once the arguments to the generic function are fixed. The request can use that parameter.

```ts {file="scale.ts" call='areas()' gives='"9 and 25"'}
import { comptime } from "lang:comptime";

function square(side: uint32): uint32 { return side * side; }

function area<N extends comptime<uint32>>(): uint32 {
    return comptime(square(N));
}

export function areas(): string {
    return `${area<3>()} and ${area<5>()}`;
}
```

## Include the test in the input

A test around a request cannot change the actual value being supplied. Here the local is known to be absent. Even though the program returns first, the compiler must process the request.

When a recursive call counts down from a static parameter `N`, use `const next = N === 0 ? 0 : N - 1;` for its next argument so that the compiler stops forming new instances at zero.

```ts {file="outside.ts" refused="CONST03"}
import { comptime } from "lang:comptime";

function square(n: uint32): uint32 { return n * n; }

export function area(): uint32 {
    const length: uint32 | null = null;
    if (length === null) { return 0; }
    return comptime(square(length));
}
```

```errors
return comptime(square(length));
                       ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant. The tested value is null here.
```

Make the test part of the request. The square operation now runs only for a present length. The answer also supplies a static argument without relying on facts from the surrounding body.

```ts {file="inside.ts" call='area()' gives='0'}
import { comptime } from "lang:comptime";

function square(n: uint32): uint32 { return n * n; }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function area(): uint32 {
    const length: uint32 | null = null;
    const cells = comptime(length === null ? uint32(0) : square(length));
    return size<cells>();
}
```

A failure during mandatory evaluation is reported at compile time. An ordinary run-time calculation that can fail keeps its usual [error handling](../errors/throwing.md).

## Give a number limits

The two limits belong to the type. The constructor checks the number
against both limits. A value equal to either limit also fails.

```ts {file="seats.ts" call="total()" gives="40"}
import { comptime } from "lang:comptime";

class Between<Low extends comptime<int32>, High extends comptime<int32>> {
    readonly value: int32;

    constructor(value: int32) {
        if (value <= Low || value >= High) {
            throw new Error(`${value} is not between ${Low} and ${High}`);
        }
        this.value = value;
    }
}

function seats(x: Between<12, 32>): int32 { return x.value * 2; }

export function total(): int32 {
    return seats(new Between<12, 32>(20));
}
```

Without `comptime` the constructor throws when the program runs if
the number is outside the limits. Ask for the value at compile time
to report a bad constant during compilation.

```ts {file="limits.ts" refused="CONST04"}
import { comptime } from "lang:comptime";

class Between<Low extends comptime<int32>, High extends comptime<int32>> {
    readonly value: int32;

    constructor(value: int32) {
        if (value <= Low || value >= High) {
            throw new Error(`${value} is not between ${Low} and ${High}`);
        }
        this.value = value;
    }
}

function known(): int32 { return new Between<12, 32>(40).value; }

export function total(): int32 {
    return comptime(known());
}
```

```errors
return comptime(known());
       ^ CONST04 found Throw A required compile-time evaluation failed. 40 is not between 12 and 32
```
