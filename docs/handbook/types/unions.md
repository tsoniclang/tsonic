# Unions and narrowing

A union type lists the types a value can have.

```ts run [example(true), example(false)] = [12.56, 6]
class Circle {
    readonly radius: float64;
    constructor(radius: float64) { this.radius = radius; }
}

class Rectangle {
    readonly width: float64;
    readonly height: float64;
    constructor(width: float64, height: float64) { this.width = width; this.height = height; }
}

type Shape = Circle | Rectangle;

function area(shape: Shape): float64 {
    if (is<Circle>(shape)) return 3.14 * shape.radius * shape.radius;
    return shape.width * shape.height;
}

export function example(round: boolean): float64 {
    if (round) return area(new Circle(2.0));
    return area(new Rectangle(2.0, 3.0));
}
```

`is<T>(value)` asks which member it is. The compiler remembers the answer: in the first `return` the shape is a `Circle`, and in the second only `Rectangle` is left.

## What can be in a union

Any types: classes, numbers, strings, functions, `null`. Members do not need a common field such as `kind`. The value itself knows which member it is, so two number types can be told apart even if they hold the same number.

```ts run [kind(true), kind(false)] = [1, 2]
function test(value: int32 | float64): int32 {
    return is<int32>(value) ? 1 : 2;
}

export function kind(whole: boolean): int32 {
    if (whole) return test(int32(3));
    return test(float64(3));
}
```

A union is flat. `(A | B) | A` is `A | B`. `undefined` and `null` are the same member.

## All cases

A union is closed: the compiler knows all its members. When every member but one has been tested, the value has the type of the last one. If a member is added later, the code after the last test no longer fits, and the compiler reports it.

```ts fails FIELD04
class Circle {
    readonly radius: float64;
    constructor(radius: float64) { this.radius = radius; }
}

class Rectangle {
    readonly width: float64;
    constructor(width: float64) { this.width = width; }
}

class Point {}

// ---
type Shape = Circle | Rectangle | Point;

export function width(shape: Shape): float64 {
    if (is<Circle>(shape)) return 2.0 * shape.radius;
    return shape.width;       // a Point has no width
}
```

```errors
return shape.width;       // a Point has no width
             ^ FIELD04 "width" found Rectangle | Point There is no member with this name. Find out with is<T>(value) or a switch which of the types it is. Then the value has the members of that one.
```

This is the way to write what other languages do with an enumeration. A case without data is a class without fields.

```ts run example() = "b"
class Low {}
class Middle {}
class High {}
type Level = Low | Middle | High;

function letter(level: Level): string {
    if (is<Low>(level)) return "c";
    if (is<Middle>(level)) return "b";
    return "a";
}

export function example(): string { return letter(new Middle()); }
```

A `switch` asks for the members one after the other. Each case ends by itself, without `break`, and several cases can share a body. A member without a case is an error, so nothing is forgotten when a union grows.

```ts run [example(1), example(2), example(3)] = ["low", "other", "none"]
class Low {}
class Middle {}
class High {}
type Level = Low | Middle | High;

function letter(level: Level | null): string {
    switch (level) {
        case is<Low>: return "low";
        case is<Middle>:
        case is<High>: return "other";
        case null: return "none";
    }
}

export function example(n: int32): string {
    if (n === 1) return letter(new Low());
    return letter(n === 2 ? new High() : null);
}
```

A `default` at the end takes what is left. To test for a type, for fields or for `null`, use a variable, a field or an element with a known index, such as `values[0]`. With a variable index, give the element a name first.

```ts fails SWITCH04
function read(values: (int32 | null)[2], i: uint32): void {
    switch (values[i]) {
        case null: return;
        case is<int32>: return;
    }
}
```

```errors
switch (values[i]) {
        ^ SWITCH04 A case that tests a type, fields or null needs a variable, a field or an element with a known index behind switch. Store the value in a const first.
```

When only a number or a text is left, a case can have a [value](../basics/control.md#if).

```ts run [port("a"), port("local"), port(null)] = [0, 80, 443]
export function port(name: string | null): int32 {
    switch (name) {
        case null: return 443;
        case "local": return 80;
        default: return 0;
    }
}
```

## Fields in common

A field that all members have with the same type can be read without a test.

```ts run [example(true), example(false)] = [3, 9]
class Cat { age: int32; constructor(age: int32) { this.age = age; } }
class Dog { name: string; age: int32; constructor(age: int32) { this.name = "dog"; this.age = age; } }

function age(pet: Cat | Dog): int32 { return pet.age; }

export function example(cat: boolean): int32 { return cat ? age(new Cat(3)) : age(new Dog(9)); }
```

To change such a field, test for the member first.

`has<{…}>(value)` asks for the members that have certain public fields, with exactly these types. It works for classes and for records.

```ts run [example(true), example(false)] = [4, 0]
class Tree { height: float64; constructor() { this.height = 2.0; } }

function age(value: { name: string, age: int32 } | Tree): int32 {
    if (has<{ age: int32 }>(value)) return value.age;
    return 0;
}

export function example(person: boolean): int32 {
    return person ? age({ name: "Ann", age: 4 }) : age(new Tree());
}
```

In a `switch` it is written `case has<{ age: int32 }>:`. The compiler finds the members that fit. The program compares only which member the value is. A case can take every member left, but it must take at least one. Outside a `switch` the test is an error if every member fits or none does.

A method cannot be called on a union, even if all members have one with this name. Describe it with an [interface](interfaces.md).

```ts fails FIELD04
class Cat { sound(): string { return "meow"; } }
class Dog { sound(): string { return "woof"; } }

export function sound(pet: Cat | Dog): string {
    return pet.sound();
}
```

```errors
return pet.sound();
           ^ FIELD04 "sound" found Cat | Dog There is no member with this name. Find out with is<T>(value) or a switch which of the types it is. Then the value has the members of that one.
```

## How long a test holds

The result of a test belongs to a place: a variable, a field or an element with a known index. It holds until something may have changed that place.

```ts run example(3) = 4
class Reading {
    value: int32 | null;
    constructor(value: int32 | null) { this.value = value; }
}

function next(reading: Reading): int32 {
    if (reading.value === null) return 0;
    return reading.value + 1;
}

export function example(n: int32): int32 { return next(new Reading(n)); }
```

To test the value of a call and use the result again, store it in a variable first.

## Changing the inside

A union that can be written to can be changed in place after a test. The member itself is changed, not a copy.

```ts run example() = 8
function add(value: mut<int32>, n: int32): void { value += n; }

export function example(): int32 {
    let total: int32 | null = 5;
    if (total !== null) add(total, 3);
    return total ?? 0;        // 8
}
```

A `mut` parameter of a union type needs a place of exactly that type. A place that only holds an `int32` cannot be passed as `mut<int32 | null>`, because the function could store `null`.

```ts fails ACCESS02
function clear(value: mut<int32 | null>): void { value = null; }

export function example(): void {
    let count = 5;
    clear(count);
}
```

```errors
clear(count);
      ^ ACCESS02 A mutable argument must match the storage type exactly.
```

## Moving out

If the union is owned, a tested member can be moved out of it. The whole union is then used up.

```ts run example() = 7
class Letter {
    page: int32;
    constructor(page: int32) { this.page = page; }
}

function open(letter: owned<Letter>): int32 { return letter.page; }

export function example(): int32 {
    const post: Letter | null = new Letter(7);
    if (post === null) return 0;
    return open(move(post));
}
```

## Restrictions

- The members are types. A union of values, such as `"left" | "right"` or `1 | 2`, does not exist.
- A function cannot return a type as its result, as `x is T` does in TypeScript. Test where you need the answer.
- A [type pattern](patterns.md) can match one or more declared members. `is<Shape>(x)` for an interface asks if the union was declared with that interface as a member. It does not look into the object.
