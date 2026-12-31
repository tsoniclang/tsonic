---
title: "Checking arguments with where"
description: "Use an ordinary function to check a size, inspect a type or validate a named scalar."
spec: ["GENERICS.md", "VALUES.md", "BOUNDARIES.md"]
---

## Check a size

A transform needs a nonzero number of samples that is a power of two. Write the test as a function and give it the array length `N`. The compiler infers `4` from the array and evaluates `isPowerOfTwo(4)`.

```ts {file="samples.ts" call='samples()' gives='4'}
import { comptime, where } from "lang:comptime";

function isPowerOfTwo(n: uint32): boolean {
    return n !== 0 && (n & (n - 1)) === 0;
}

function width<N extends comptime<uint32> & where<isPowerOfTwo, N>>(
    data: float32[N]
): uint32 {
    return N;
}

export function samples(): uint32 {
    const data: float32[4] = [1, 2, 3, 4];
    return width(data);
}
```

Every input is explicit. For example, `where<canMove, State, To>` checks a transition using both the original and the new state. The compiler waits until the arguments are known. If the function returns `false`, the diagnostic names the function and inputs at the use. A thrown error supplies its own message.

Put several checks in order with `&`. The first one that fails stops the application. The compiler shares an answer for the same function and inputs. A check cannot choose between overloads.

## Inspect a type

A type argument reaches a check as the same description you get from [ast](../compile-time/ast.md). Here `save` requires a basic type named `uint8`. The running program needs only the value.

```ts {file="octet.ts" call='octet()' gives='true'}
import { where } from "lang:comptime";
import { BasicType, TypeAst } from "common:ast";

function isOctet(t: TypeAst): boolean {
    return is<BasicType>(t) && t.name === "uint8";
}

function save<T extends where<isOctet, T>>(value: T): boolean {
    return true;
}

export function octet(): boolean {
    const byte: uint8 = 8;
    return save(byte);
}
```

The body still has to work for its declared bounds. For example, to call `value.clone()`, require [Clone](capabilities.md) as well. An implementation of an interface method keeps the same checks in the same order, even when it renames the parameters.

## Name a checked scalar

A `Month` holds a `uint8` from 1 through 12. The underscore supplies the value passed to `Month`. To work with the number again, read its exact base with `uint8(month)`.

```ts {file="calendar.ts" call='august()' gives='8'}
import { where } from "lang:comptime";

function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;

export function august(): uint8 {
    const month = Month(8);
    return uint8(month);
}
```

The check for `Month(8)` runs at compile time. The program stores the number directly. Assigning, copying and returning the month preserve its type without another check. The compiler rejects a known invalid month at its construction.

```ts {file="invalid.ts" refused="CONST03"}
import { where } from "lang:comptime";

function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;

export function invalid(): uint8 {
    return uint8(Month(13));
}
```

```errors
return uint8(Month(13));
             ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant. isMonth(13) returned false
```

For a value received at run time, construction evaluates the input once, calls the same function once and throws on failure. Handle the error where you have enough information to decide what to do.

```ts {file="input.ts" call='message()' gives='"isMonth(13) returned false"'}
import { where } from "lang:comptime";

function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;

function display(n: uint8): string {
    try {
        const month = Month(n);
        return `${month}`;
    } catch (error) {
        return error.message;
    }
}

export function message(): string { return display(13); }
```

The base can be a number, `char`, `boolean` or `string`. You can compare two months, display a month or use it as a [map key](../collections/maps.md). A literal alone cannot supply a month. There is no default value, arithmetic or mutable access to the underlying number. A checked scalar never satisfies `Plain`.

Use `string(tag)` or `boolean(flag)` to read a checked string or boolean. The value must have that exact base.

```ts {file="labels.ts" call='label()' gives='"ready"'}
import { where } from "lang:comptime";

function present(s: string): boolean { return s !== ""; }
function enabled(b: boolean): boolean { return b; }
type Tag = string & where<present, _>;
type Flag = boolean & where<enabled, _>;

export function label(): string {
    const tag = Tag("ready");
    const flag = Flag(true);
    return boolean(flag) ? string(tag) : "";
}
```

## Share an operation across base types

A bound like `base<uint8 | uint16>` accepts an ordinary number of either width or a named type over one of them. `base(value)` reads the underlying scalar without a check. The original value keeps its type.

```ts {file="range.ts" call='period()' gives='5'}
import { base, comptime, where } from "lang:comptime";

function inRange(n: uint8, low: uint8, high: uint8): boolean {
    return n >= low && n <= high;
}
type Between<Low extends comptime<uint8>, High extends comptime<uint8>> =
    uint8 & where<inRange, _, Low, High>;

function numberOf<K extends base<uint8 | uint16>>(value: K): uint32 {
    return uint32(base(value));
}

export function period(): uint32 {
    return numberOf(Between<1, 12>(5));
}
```

`Between<1, 12>` and `Between<0, 11>` are different types even for the value `5`. Two declarations with the same base, selected function and ordered inputs name the same type.
