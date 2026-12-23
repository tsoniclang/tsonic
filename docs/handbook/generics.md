# Generics

A type parameter stands for a type that is chosen at the use.

```ts run example() = 7
class Pair<A, B> {
    readonly first: origins<A, first>;
    readonly second: origins<B, second>;
    constructor(first: owned<A>, second: owned<B>) {
        this.first = move(first);
        this.second = move(second);
    }
}

function second<A, B>(pair: Pair<A, B>): borrow<B> { return pair.second; }

export function example(): int32 {
    const pair = new Pair<string, int32>("seven", 7);
    return second(pair);
}
```

The compiler makes a version of the code for each set of types. An `int32` in a `Pair` is stored as an `int32`.

`origins<A, first>` says that the value in this field came from the parameter `first`. A type argument can be a type that holds a [borrow](views.md), and then the compiler has to know which of the two parameters the borrow came from. A class that stores only one such value does not need this, because there is only one answer.

## What the body may do

The body is checked once, before it is used. It can do with a `T` only what is allowed for every type: move it, pass it on, read it. For more, add a bound.

```ts fails FIELD04
function area<T>(shape: T): int32 {
    return shape.area();
}

export function example(): int32 { return area(3); }
```

```errors
return shape.area();
             ^ FIELD04 This receiver has no such member.
```

```ts run example() = 4
interface Shape { area(): int32; }

class Square implements Shape {
    area(): int32 { return 4; }
}

// ---
function area<T extends Shape>(shape: T): int32 {
    return shape.area();
}

export function example(): int32 { return area(new Square()); }
```

A bound can also ask for fields. A record or a class fits if it has them as public fields with these types. The body can read them, and cannot change them.

```ts run example() = 7
function size<T extends { width: int32, height: int32 }>(shape: T): int32 {
    return shape.width + shape.height;
}

export function example(): int32 { return size({ width: 3, height: 4, name: "door" }); }
```

`has<{ width: int32 }>(shape)` asks the same for a type parameter without such a bound. Each type that a caller chooses has its own answer.

A mistake in the body of a generic function is found in the body, also if nobody uses it. The type arguments do not choose other functions or overloads.

Some rules depend on the type that a caller chooses: whether a value [must be finished](finish.md), and whether it [borrows from something](origins.md). These rules are checked again for each type. The error appears at the place in the body, and its related places name the call that chose the type.

```ts fails ORIGIN02
class Stack<T> {
    items: T[];
    constructor() { this.items = []; }

    push(this: mut<Stack<T>>, item: owned<T>): void { this.items.add(move(item)); }
}

export function example(): void {
    let numbers = new Stack<int32>();
    numbers.push(1);
    let steps = new Stack<() => int32>();
    steps.push(() => 1);
}
```

```errors
push(this: mut<Stack<T>>, item: owned<T>): void { this.items.add(move(item)); }
                                                                 ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

A function value can borrow, and `push` would keep it longer than the call lasts. For `int32` the same class is right.

## Values of an unknown type

A `T` may be a type that cannot be copied. The body takes it as `owned<T>` and hands it on with `move`. With `<T extends Copyable>` the body can also copy it.

```ts run example() = 8
class Two<T> {
    readonly a: origins<T, a>;
    readonly b: origins<T, b>;
    constructor(a: owned<T>, b: owned<T>) { this.a = move(a); this.b = move(b); }
}

function twin<T extends Copyable>(item: T): Two<T> {
    return new Two<T>(copy(item), copy(item));
}

export function example(): int32 {
    const pair = twin(int32(4));
    return pair.a + pair.b;
}
```

A `T` may also be a value that [must be finished](finish.md), such as an open transaction. So a generic function cannot throw one away. It cannot do so in a hidden way either, by writing over a variable that still has one.

```ts fails FINISH02
class Box<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }

    replace(this: mut<Box<T>>, next: owned<T>): void {
        this.item = move(next);    // what happens to the old item?
    }
}

export function example(): void {
    let box = new Box<int32>(1);
    box.replace(2);
}
```

```errors
this.item = move(next);    // what happens to the old item?
^ FINISH02 Consume the required owner on every path, including failure and cancellation.
```

This is refused for every bound, also for `Copyable`. For a class such as `Numbers` that is not generic, the same method is fine.

## Type arguments

A call finds the type arguments from its arguments. In an array literal the elements say the type.

```ts run example() = 13
function each<T>(items: T[], use: (item: T) => int32): int32 {
    let sum: int32 = 0;
    for (const item of items) sum += use(item);
    return sum;
}

export function example(): int32 {
    return each([1, 2, 3], x => x * 2) + each(["a"], text => 1);
}
```

From a union a parameter gets what the other members leave.

```ts run example(4) = 5
function orElse<T extends Copyable>(value: T | null, other: T): origins<T, value | other> {
    return value === null ? copy(other) : copy(value);
}

export function example(n: int32): int32 {
    const found: int32 | null = n > 3 ? n : null;
    return orElse(found, 0) + orElse(null, 1);    // T is int32 in both calls
}
```

A call such as `orElse(null, null)` says nothing about `T` and is refused.

The expected result is not used.

```ts fails CALL06
class Box<T> {
    item: T | null;
    constructor() { this.item = null; }
}

function empty<T>(): Box<T> { return new Box<T>(); }

// ---
export function example(): void {
    const box: Box<int32> = empty();
}
```

```errors
const box: Box<int32> = empty();
                        ^ CALL06 Generic arguments could not be determined consistently.
```

Write `empty<int32>()`. `new` always needs its type arguments: `new Box<int32>()`.

## No conversion between uses

`Box<Cat>` is not a `Box<Animal>`, even if `Cat` implements `Animal`. A function that takes a `mut<Box<Animal>>` could otherwise put a dog into the box of cats.

## Restrictions

- Type parameters have no default.
- A type parameter cannot be used as a value: there is no `new T()`. Pass a function that makes one.
- All type arguments are given, or none of them.
- `extends` accepts interfaces, capabilities, `typefn` and `comptime`. It does not accept a class or a union.
