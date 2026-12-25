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

`origins<A, first>` says that the value in this field came from the parameter `first`. A type argument can be a type that holds a [borrow](../ownership/views.md), and then the compiler has to know which of the two parameters the borrow came from. A class whose constructor has only one such input does not need this, because there is only one answer. Every input counts that is lent or that can hold a borrow itself, but beside another one a `name: string` or a `right: boolean` [does not](../ownership/origins.md).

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
             ^ FIELD04 "area" found T There is no member with this name.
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

Some rules depend on the type that a caller chooses: whether a value [must be finished](../resources/finish.md), whether it can be `null`, and whether it [borrows from something](../ownership/origins.md). These rules are checked again for each type. The error appears at the place in the body, and its related places name the call that chose the type.

```ts fails FIELD04
class Stack<T> {
    items: T[];
    constructor() { this.items = []; }

    push(this: mut<Stack<T>>, item: owned<T>): void { this.items.add(move(item)); }
    pop(this: mut<Stack<T>>): T | null { return this.items.pop(); }
}

export function example(): void {
    let numbers = new Stack<int32>();
    numbers.push(1);
    numbers.pop();
    let gaps = new Stack<int32 | null>();
    gaps.push(null);
    gaps.pop();
}
```

```errors
pop(this: mut<Stack<T>>): T | null { return this.items.pop(); }
                                                       ^ FIELD04 "pop" There is no member with this name.
```

`pop` gives `null` for an empty list, so a list whose elements can be `null` does not have it. For `int32` the same class is right.

If a function keeps a value that borrows, the error is at the call, because only the caller knows how long the value lives.

```ts fails ORIGIN02
class Stack<T> {
    items: T[];
    constructor() { this.items = []; }

    push(this: mut<Stack<T>>, item: owned<T>): void { this.items.add(move(item)); }
}

export function example(): void {
    let steps = new Stack<() => int32>();
    steps.push(() => 1);
    for (let i: int32 = 0; i < 3; i += 1) {
        const step = i * 2;
        steps.push(() => step);
    }
}
```

```errors
steps.push(() => step);
           ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

## Numbers of several types

A bound can be a union of numeric types. `T` is then one of them, and the body can calculate with it.

```ts run example() = [6, 4]
function sum<T extends int32 | float64>(values: Slice<T>): T {
    let total: T = 0;
    for (const value of values) total += value;
    return total;
}

export function example(): float64[] {
    return [float64(sum([1, 2, 3])), sum([1.5, 2.5])];
}
```

The body can use an operator if every type of the bound has it. `&` and `<<` are refused for `int32 | float64`, because a float has no bits to work on. A written number such as `0` is a `T` if it fits every type of the bound, so `0.5` is refused here.

```ts fails NUM01
function half<T extends int32 | float64>(x: T): T {
    return x * 0.5;
}
```

```errors
return x * 0.5;
           ^ NUM01 expected int32 found Float The numeric literal does not fit the required type.
```

The operators do what they do for the type that the caller chooses: `x / 2` drops the fraction of an `int32` and keeps that of a `float64`. Two values of the same `T` can be used together. A `T` and an `int32` cannot, also if `T` can be `int32`. Convert the `T` first, with `int32(x)` or `float64(x)`. There is no way back: `T(x)` does not exist.

A `switch` can ask which type it is. The cases need all types of the bound, or a `default`.

```ts run [example(), name(7.5)] = ["int32", "float64"]
function nameOf<T extends int32 | float64>(x: T): string {
    switch (x) {
        case is<int32>:   return "int32";
        case is<float64>: return "float64";
    }
}

// ---
export function name(x: float64): string { return nameOf(x); }
export function example(): string { return nameOf(7); }
```

`T` is one type of the bound and never the union itself. A value of the type `int32 | float64` is no argument for `sum` or `nameOf`; test it with `is` first. The types of the bound do not help to find `T` either: `sum([1, 2])` is a `sum<int32>`, because a bare `1` is an `int32`.

A bound like this takes only numeric types, and it stands alone. Such a `T` can always be copied, so `& Copyable` is not needed.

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

A `T` may also be a value that [must be finished](../resources/finish.md), such as an open transaction. So a generic function cannot throw one away. It cannot do so in a hidden way either, by writing over a variable that still has one.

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
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation. A value of a type parameter can have a @finish method, so it is neither dropped nor overwritten. Hand it on with move, or write <T extends Copyable>.
```

A value that can be copied never has to be finished. So the same method is allowed with the bound `Copyable` or `ImplicitlyCopyable`.

```ts run example() = 2
class Box<T extends Copyable> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }

    replace(this: mut<Box<T>>, next: owned<T>): void { this.item = move(next); }
}

export function example(): int32 {
    let box = new Box<int32>(1);
    box.replace(2);
    return box.item;
}
```

Without the bound, a list or a map can take the values: `items.add(move(next))` puts a value there, and nothing is thrown away. In a class that is not generic the type is known, and the bound is not needed.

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

The first type arguments can be written. The call then finds the others.

```ts run example() = "2 of 3"
class Counter<Unit> {
    count: int32;
    constructor(count: int32) { this.count = count; }
}

function counter<Unit, Item>(items: Slice<Item>): Counter<Unit> { return new Counter<Unit>(int32(items.count)); }

class Page {}

export function example(): string {
    const pages = counter<Page>(["a", "b"]);         // Unit is Page, and Item is string
    const lines = counter<string>([1, 2, 3]);
    return `${pages.count} of ${lines.count}`;
}
```

## Default types

A type parameter of a class, an interface or an alias can have a default. It is used where the argument is left out.

```ts run example() = 7
class Box<T = int32> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

type Pair<A, B = A> = { first: A; second: B };
class Buffer<N extends comptime<uint32> = 64> {
    data: uint8[N];
    constructor() { this.data = new uint8[N](); }
}

export function example(): int32 {
    const box: Box = new Box(4);
    const same: Pair<int32> = { first: 1, second: 2 };
    const other: Pair<int32, string> = { first: 1, second: "b" };
    const small = new Buffer<16>();
    return box.item + same.second + other.first;
}
```

`Box` and `Box<int32>` are one type. The parameters with a default stand last, and a default can use the ones before it. It has to fulfil the bound of its parameter.

The inputs of a constructor do not choose the type:

```ts fails CALL03
class Box<T = int32> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

// ---
export function example(): void {
    const box = new Box("x");
}
```

```errors
const box = new Box("x");
                    ^ CALL03 expected int32 found string The argument does not match its parameter.
```

Write `new Box<string>("x")`.

## Results that come from a function

A function with the result `R` can give a value that holds a borrow, because `R` can be such a type. So a generic function that collects results says where they come from: from the items, or from the function itself.

```ts run example() = "2, 4, 6"
function map<T, R>(items: Slice<T>, change: (item: T) => R): origins<R[], items | change> {
    let results: R[] = [];
    for (const item of items) results.add(change(item));
    return move(results);
}

function reduce<T, A>(items: Slice<T>, start: owned<A>, join: (total: owned<A>, item: T) => origins<A, total | item>): origins<A, items | start | join> {
    let total = move(start);
    for (const item of items) total = join(move(total), item);
    return move(total);
}

export function example(): string {
    const doubled = map([1, 2, 3], n => n * 2);
    return reduce(doubled, "", (text, n) => text === "" ? `${n}` : `${text}, ${n}`);
}
```

`origins<A, total | item>` in the type of `join` is needed for the same reason: the new total can hold what was in the old one or in the item.

If the result is always a type without a borrow, such as `int32` or `string`, nothing has to be written.

## Types from a claim

A class says with `implements` which interface it has. A call can take a type argument from there, if the arguments say nothing else about it:

```ts run example() = 3
interface Source<T> { next(): T; }

class Counter implements Source<int32> {
    private count: int32;
    constructor() { this.count = 3; }
    next(): int32 { return this.count; }
}

function first<T>(source: Source<T>): T { return source.next(); }
function take<S extends Source<T>, T>(source: S): T { return source.next(); }

export function example(): int32 {
    const a = first(new Counter());
    return a === take(new Counter()) ? a : 0;
}
```

In `first`, `T` is `int32` because `Counter` implements `Source<int32>`. In `take`, `S` is `Counter`, and `T` comes from the bound of `S`.

A function that fits without a claim comes first. If a class implements the interface with several types and no other argument decides, the call is `CALL06`, and you write the type.

## The expected result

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
                        ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other. Nothing here says what the type parameter is. Write it in the call, as in make<int32>() or new Box<int32>().
```

Write `empty<int32>()`. `new` needs its type arguments too, as in `new Box<int32>()`, unless they have [defaults](#default-types).

## No conversion between uses

`Box<Cat>` is not a `Box<Animal>`, even if `Cat` implements `Animal`. A function that takes a `mut<Box<Animal>>` could otherwise put a dog into the box of cats.

## Restrictions

- The type parameters of a function or a method have no default.
- A type parameter cannot be used as a value: there is no `new T()`. Pass a function that makes one.
- A call can leave out only the last type arguments. `new` can leave out those that have a default.
- `extends` accepts interfaces, capabilities, fields, unions of numeric types, `typefn` and `comptime`. It does not accept a class or another union.
