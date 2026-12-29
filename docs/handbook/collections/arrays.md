---
title: "Fixed arrays"
description: "A fixed array holds a known number of values of the same type. Use one when a missing or extra value would be a mistake."
spec: ["lld/17-arrays.md", "OWNERSHIP.md"]
---

## Keep three measurements together

A parcel has three dimensions. Write `int32[3]` for three whole numbers and put the values in square brackets. The first position is `0`, so the last of the three is `2`.

```ts {file="parcel.ts" call="smallParcel()" gives="6000"}
function volume(cm: int32[3]): int32 {
    return cm[0] * cm[1] * cm[2];
}

export function smallParcel(): int32 {
    const sides = [30, 20, 10];
    return volume(sides);
}
```

The compiler gives `sides` the type `int32[3]`. In TypeScript an array literal like this usually gives a resizable `number[]`. In Tsonic, write `let sides: int32[] = [30, 20, 10]` to make a [list](lists.md) that can grow.

## Require the right number of values

The size is part of the type. A construction such as `new int32[twice(4)]()` asks the compiler for the result of the call. An annotation can use a name such as `int32[width]` or `int32[page.w]`. The [size](../compile-time/static.md) must fit `uint32`. Zero is allowed.

A missing element is a type error. A square envelope still needs a thickness if the program asks for three dimensions.

```ts {file="envelope.ts" refused="CALL02"}
export function thickness(): int32 {
    const cm: int32[3] = [20, 20];
    return cm[2];
}
```

```errors
const cm: int32[3] = [20, 20];
                     ^ CALL02 expected 3 found 2 No signature accepts this number of arguments, or an array has another number of elements.
```

Give every position a value. Where a variable, parameter or result specifies the element type, the compiler checks each value against it.

```ts {file="envelope.ts" call="thickness()" gives="1"}
export function thickness(): int32 {
    const cm: int32[3] = [20, 20, 1];
    return cm[2];
}
```

Without a specified type, `[1, 2]` contains `int32` values and `[1, 2.5]` contains `float64` values. Give an empty array a type, as in `const none: int32[0] = []`. To mix numbers with missing measurements, write `const cm: (int32 | null)[3] = [20, 20, null]`.

A zero-length array stores no element. Even the following recursive [class](../types/classes.md) has a fixed size because it contains no child. Use a [list](trees.md) for a tree that can grow.

```ts {file="leaf.ts" result="compiles"}
export class Leaf {
    children: Leaf[0];
    constructor() { this.children = []; }
}
```

## Start with zeroes

`new int32[3]()` reserves three positions and puts zero in each. Use `let` to change an element. A `const` protects the elements as well as the variable.

```ts {file="deliveries.ts" call="afternoon()" gives="5"}
export function afternoon(): int32 {
    let deliveries = new int32[3]();
    deliveries[1] += 2;
    deliveries[1] += 3;
    return deliveries[1];
}
```

Numbers start at zero, booleans at `false` and types that include `null` at `null`. An array of such arrays starts with a separate array in each position. For any other element type, supply the values yourself. An array of size zero needs no starting value.

## Change an element

An assignment to an element of a `const` fails even when the size stays the same.

```ts {file="edit.ts" refused="FIELD06"}
export function shorterShift(): int32 {
    const hours = [8, 8, 8];
    hours[1] = 6;
    return hours[1];
}
```

```errors
hours[1] = 6;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Here “field” means the element at position 1. Use `let` for a schedule you plan to update.

```ts {file="edit.ts" call="shorterShift()" gives="6"}
export function shorterShift(): int32 {
    let hours = [8, 8, 8];
    hours[1] = 6;
    return hours[1];
}
```

## Read a position chosen at run time

Use a `uint32` for an index. The first invalid position is the size of the array. A known index outside the array is a compiler error.

```ts {file="shift.ts" refused="INDEX01"}
export function lastShift(): string {
    const shifts = ["morning", "afternoon", "night"];
    return shifts[3];
}
```

```errors
return shifts[3];
              ^ INDEX01 expected 3 found 3 The index is outside the collection bounds.
```

In `expected 3 found 3`, the first number is the size of the array and the second is the index you supplied. The valid positions are 0, 1 and 2. Use `shifts[2]` for the night shift. If a caller supplies the index, the program checks it when it reads the element. An invalid position throws an error.

```ts {file="shift.ts" call="shift(3)" throws="The index is out of range"}
export function shift(position: uint32): string {
    const shifts = ["morning", "afternoon", "night"];
    return shifts[position];
}
```

## Exchange two elements

`swap` checks both positions before it moves either value. Two equal positions leave the array unchanged.

```ts {file="rota.ts" call="firstDriver(2)" gives='"Mei"'}
export function firstDriver(replacement: uint32): string {
    let drivers = ["Sam", "Jo", "Mei"];
    drivers.swap(0, replacement);
    return drivers[0];
}
```

The array owns its elements. Moving one out would leave a hole. Use `replace` to take an element and put a new one in its place in the same operation.

```ts {file="cover.ts" call="coverShift()" gives='"Jo"'}
import { replace } from "common:ownership";

export function coverShift(): string {
    let drivers = ["Sam", "Jo", "Mei"];
    return replace(drivers[1], "Kim");
}
```

## Keep the original measurements

An array has one owner, even if each of its elements is a number. Giving the array a second name would require a copy. A fixed array allows neither an automatic copy nor `sides.clone()`.

```ts {file="packing.ts" refused="BODY04"}
export function boxedWidth(): int32 {
    const sides = [30, 20, 10];
    let box = sides;
    box[1] += 2;
    return box[1];
}
```

```errors
let box = sides;
          ^ BODY04 expected Copy found int32[3] This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

If you are done with `sides`, write `let box = move(sides)`. That hands the array to `box`. You cannot read `sides` afterwards.

If you need both arrays, make a second one from the elements. A parameter such as `cm: int32[3]` lets the function read the array without copying it. Reading each number copies that number into the new array.

```ts {file="packing.ts" call="widths()" gives='"20 and 22"'}
function dimensions(cm: int32[3]): int32[3] {
    return [cm[0], cm[1], cm[2]];
}

export function widths(): string {
    const sides = [30, 20, 10];
    let box = dimensions(sides);
    box[1] += 2;
    return `${sides[1]} and ${box[1]}`;
}
```

When you need a list, `[...sides]` copies the numbers into one. It always gives a list, even when the source has a fixed size.

```ts {file="quote.ts" call="quote()" gives="4"}
export function quote(): uint32 {
    const sides = [30, 20, 10];
    let measurements = [...sides];
    measurements.push(2);
    return measurements.len();
}
```

## Use the same calculation for different sizes

A fixed array has no `length` property. Use `for…of` to visit every value in order. Give the size a name with `N extends comptime<uint32>` when a function accepts more than one size. The compiler takes `N` from each argument.

```ts {file="weekly.ts" call="totalParcels()" gives="35"}
import { comptime } from "lang:comptime";

function sum<N extends comptime<uint32>>(counts: int32[N]): int32 {
    let total = 0;
    for (const count of counts) { total += count; }
    return total;
}

export function totalParcels(): int32 {
    const weekdays = [4, 5, 6, 7, 8];
    const weekend = [3, 2];
    return sum(weekdays) + sum(weekend);
}
```

## Check whether a parcel fits

A customer can turn the parcel. Order the three dimensions of each box before comparing them, so that the shortest sides are compared with each other. The two arrays keep their original sizes.

```ts {file="locker.ts" call="fits()" gives="true"}
function order(sides: mut<int32[3]>): void {
    if (sides[0] > sides[1]) {
        sides.swap(0, 1);
    }
    if (sides[1] > sides[2]) {
        sides.swap(1, 2);
    }
    if (sides[0] > sides[1]) {
        sides.swap(0, 1);
    }
}

function inside(box: int32[3], space: int32[3]): boolean {
    return box[0] <= space[0]
        && box[1] <= space[1]
        && box[2] <= space[2];
}

export function fits(): boolean {
    let parcel = [30, 10, 20];
    let locker = [15, 35, 25];

    order(parcel);
    order(locker);
    return inside(parcel, locker);
}
```
