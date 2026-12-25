# Tsonic for TypeScript programmers

Tsonic looks like TypeScript and most of what you know about its syntax still applies. The meaning is different. TypeScript describes JavaScript programs and then removes the types. In Tsonic the types decide what the program does.

This page goes through the differences you will meet first. Each section links to the chapter with the details.

## There is no `number`

You choose a size. A number takes its type from where it is used. Without an expected type a whole number is an `int32`, and a number with a decimal point or an exponent is a `float64`.

```ts compiles
export function area(width: int32, height: int32): int32 {
    return width * height;
}

export function half(x: float64): float64 {
    return x / 2.0;
}
```

Arithmetic takes numbers of the same type. A shift count or the exponent of an integer power is a `uint32`. To convert, call the type you want.

```ts fails BODY03
export function total(count: uint32, extra: int32): uint32 {
    return count + extra;
}
```

```errors
return count + extra;
               ^ BODY03 expected uint32 found int32 An operand has an incompatible type for this operation.
```

```ts run total(40, 2) = 42
export function total(count: uint32, extra: int32): uint32 {
    return count + uint32(extra);
}
```

See [Numbers](../basics/numbers.md).

## Conditions are booleans

There is no truthiness. A number, a string or a possibly missing value cannot be used as a condition.

```ts fails BODY03
export function any(count: uint32): boolean {
    if (count) return true;
    return false;
}
```

```errors
if (count) return true;
    ^ BODY03 expected boolean found uint32 An operand has an incompatible type for this operation.
```

Write the test you mean.

```ts run [any(0), any(3)] = [false, true]
export function any(count: uint32): boolean {
    return count !== 0;
}
```

`==` and `!=` do not exist. Use `===` and `!==`.

## `null` and `undefined` are the same

Both words are accepted and both mean that there is no value. A type has to allow it, with `| null`. Zero, `false` and the empty string are values, so `??` leaves them alone.

```ts run [size(0), size(null)] = [0, 4]
export function size(value: uint32 | null): uint32 {
    return value ?? 4;
}
```

## Two classes are two types

An object literal such as `{ name: "Mira", age: 55 }` works as you expect, and its type is [its fields](../types/records.md). A class is different: two classes with the same fields are still two different types.

```ts fails CALL03
class Metres {
    value: float64;
    constructor(value: float64) { this.value = value; }
}

class Feet {
    value: float64;
    constructor(value: float64) { this.value = value; }
}

function climb(height: Metres): void {}

export function example(): void {
    climb(new Feet(30.0));
}
```

```errors
climb(new Feet(30.0));
      ^ CALL03 expected Metres found Feet The argument does not match its parameter.
```

A class implements an interface only if it says so. Having the right methods is not enough. To ask for fields instead of a type, use [`has`](../types/records.md#asking-for-fields).

## Assignment does not share

In TypeScript, `b = a` gives you two names for one object. In Tsonic a class is a value. If the class allows it, assignment makes a copy. If not, you must say what you want.

```ts fails BODY04
class Settings {
    volume: int32;
    constructor(volume: int32) { this.volume = volume; }
}

export function example(): void {
    const a = new Settings(3);
    const b = a;
}
```

```errors
const b = a;
          ^ BODY04 expected ImplicitlyCopyable found Settings This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

`move(a)` hands the value to `b`, and `a` can no longer be used.

```ts run example() = 3
class Settings {
    volume: int32;
    constructor(volume: int32) { this.volume = volume; }
}

export function example(): int32 {
    const a = new Settings(3);
    const b = move(a);
    return b.volume;
}
```

See [Owning, reading and changing](../ownership/ownership.md).

## A result is given away with `move`

A `return` hands over a value too. A list, a map or an object that cannot be copied has to be moved out of its variable.

```ts fails BODY04
export function upTo(n: int32): int32[] {
    let list: int32[] = [];
    for (let i = 1; i <= n; i += 1) list.add(i);
    return list;
}
```

```errors
return list;
       ^ BODY04 expected ImplicitlyCopyable found int32[] This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

Write `return move(list);`. Numbers, booleans and strings are copied, and `return new Settings(3);` has nothing to move. The reason is in [Giving a result back](../ownership/ownership.md#giving-a-result-back).

## Brackets make an array

`[1, 2]` is an array with a fixed size. It is a list only where the type asks for one, so a list that grows starts with its type: `let list: int32[] = [];`. See [Lists](../collections/lists.md).

## An input cannot change what the call changes

`list.remove(list.count - 1)` works as in TypeScript: the count is read, and then the call changes the list. But an input cannot change the list itself, as in `list.add(list.pop() ?? 0)`. The compiler refuses this with `ACCESS03`. Take the value out in a statement before.

```ts run example() = 6
function double(list: mut<int32[]>): void {
    const last = list.pop() ?? 0;
    list.add(last * 2);
}

export function example(): int32 {
    let list: int32[] = [1, 2, 3];
    double(list);
    return list[2];
}
```

See [One change at a time](../ownership/ownership.md#one-change-at-a-time).

## Parameters are read-only

A function needs `mut<T>` to change an argument that the caller keeps. With `owned<T>` it gets a value of its own.

```ts fails FIELD06
class Settings {
    volume: int32;
    constructor(volume: int32) { this.volume = volume; }
}

export function mute(settings: Settings): void {
    settings.volume = 0;
}
```

```errors
settings.volume = 0;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

The same is true of `this`. A method that changes its object declares it.

```ts run example() = 0
class Settings {
    volume: int32;
    constructor(volume: int32) { this.volume = volume; }

    mute(this: mut<Settings>): void { this.volume = 0; }
}

export function example(): int32 {
    let settings = new Settings(3);
    settings.mute();
    return settings.volume;
}
```

## Several names from one value

Destructuring works for declarations, inputs, loops and assignments. A part that cannot be copied is lent, and not shared.

```ts run example() = 43
function area({ width, height }: { width: int32, height: int32 }): int32 {
    return width * height;
}

export function example(): int32 {
    const [first, ...others] = [1, 2, 3];
    return area({ width: 10, height: 4 }) + first + int32(others.count);
}
```

See [Several names from one value](../basics/variables.md#several-names-from-one-value).

## The type of a result can be left out

Most functions that are not exported get their result types from their bodies, as in TypeScript. An exported function needs a written result type. See [The type of the result](../basics/functions.md#the-type-of-the-result).

## `is` replaces `typeof` and `instanceof`

`is<T>(value)` tests which member of a union you have. It works for every type, including two kinds of number, and it narrows the value the way `typeof` does.

```ts run [percent(50), 1] = [50, 1]
function read(reading: int32 | float64): float64 {
    if (is<int32>(reading)) return float64(reading);
    return reading * 100.0;
}

export function percent(n: int32): float64 { return read(n); }
```

A `switch` goes over the members of a union. The compiler refuses it if a member is missing.

```ts run [example(0), example(1)] = ["a number", "nothing"]
function kind(value: int32 | string | null): string {
    switch (value) {
        case is<int32>:  return "a number";
        case is<string>: return "a text";
        case null:       return "nothing";
    }
}

export function example(n: int32): string {
    return kind(n === 0 ? 5 : null);
}
```

See [Unions and narrowing](../types/unions.md#all-cases). There are no `as` casts or non-null assertions (`value!`). The boolean operator `!value` works as usual.

## Importing a module runs nothing

A module contains declarations and constants. It has no statements of its own, so the order of imports cannot matter. A program starts at an exported function called `main`.

## What is missing

These parts of TypeScript do not exist in Tsonic.

| Missing | Use |
| --- | --- |
| `any`, `unknown`, `as`, `value!` | Unions and `is<T>` |
| `number` | A sized number type |
| `var` | `let` and `const` |
| `a?.b` | Compare `a` with `null` first |
| `==`, `!=` | `===` and `!==` |
| Class inheritance (`extends`) | Interfaces and fields |
| Optional and default parameters | Overloads |
| `{ [name: string]: T }` | `Map<string, T>` |
| Getters and setters | Methods |
| `T extends A \| B` with any types | [Numeric types only](../types/generics.md#numbers-of-several-types), and `T` is one of them, never the union |
| Conditional and mapped types | Generics, overloads and `comptime` |
| `for...in` | `for`, `for...of` and `while` |
| Default exports, dynamic `import()` | Named exports |

[Everything Tsonic leaves out](restrictions.md) has the complete list.
