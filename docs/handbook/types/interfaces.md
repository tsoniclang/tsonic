# Interfaces

An interface lists methods. A class that has them says so with `implements`.

```ts run example() = 6
interface Shape {
    area(): int32;
}

class Square implements Shape {
    readonly side: int32;
    constructor(side: int32) { this.side = side; }
    area(): int32 { return this.side * this.side; }
}

class Bar implements Shape {
    readonly length: int32;
    constructor(length: int32) { this.length = length; }
    area(): int32 { return this.length; }
}

function total(a: Shape, b: Shape): int32 {
    return a.area() + b.area();
}

export function example(): int32 {
    return total(new Square(2), new Bar(2));
}
```

Having the right methods is not enough.

```ts fails CALL03
interface Shape { area(): int32; }

class Square {
    area(): int32 { return 4; }
}

function measure(shape: Shape): int32 { return shape.area(); }

// ---
export function example(): int32 {
    return measure(new Square());    // Square does not say that it is a Shape
}
```

```errors
return measure(new Square());    // Square does not say that it is a Shape
               ^ CALL03 expected Shape found Square The argument does not match its parameter.
```

## Two ways to use one

**As a type.** A value of type `Shape` can be an object of any class that implements it. Which `area` is called is decided when the program runs. A list, a field or a result can hold different classes.

**As a bound.** With `<T extends Shape>` the compiler calls the method directly when `T` is a class. If `T` is `Shape` itself, the value keeps its choice of method and the call goes through the interface.

```ts run example() = 9
interface Shape { area(): int32; }

class Square implements Shape {
    readonly side: int32;
    constructor(side: int32) { this.side = side; }
    area(): int32 { return this.side * this.side; }
}

// ---
function measure<T extends Shape>(shape: T): int32 { return shape.area(); }

export function example(): int32 {
    return measure(new Square(3));
}
```

Use the type when classes are mixed, and the bound otherwise. The bound also lets a function return the same class that it was given.

An interface type is never chosen for you. `const s = new Square(3)` is a `Square`. Write `const s: Shape = new Square(3)` to forget the class.

## A function that makes one

A value of an interface type can hold a borrow, because some class that implements the interface could. So the result of a function depends on the inputs that are lent to it. With one such input the compiler fills this in, and the input counts as in use for as long as the result is. With several it asks for [`origins<Shape, …>`](../ownership/origins.md), and a string, a number or a boolean does not count beside another one.

If the result has nothing to do with the inputs, take them as `owned`. Strings are copied for it, and nobody has to write more at the call.

```ts run example() = [16, 5]
interface Shape { area(): int32; }

class Square implements Shape {
    readonly side: int32;
    constructor(side: int32) { this.side = side; }
    area(): int32 { return this.side * this.side; }
}

class Bar implements Shape {
    readonly length: int32;
    constructor(length: int32) { this.length = length; }
    area(): int32 { return this.length; }
}

// ---
function make(kind: owned<string>, size: owned<int32>): Shape {
    if (kind === "square") return new Square(size);
    return new Bar(size);
}

export function example(): int32[] {
    const shapes: Shape[] = [make("square", 4), make("bar", 5)];
    return [shapes[0].area(), shapes[1].area()];
}
```

## Methods that change the object

An interface says what a method does with `this`, as a class does.

```ts run example() = 3
interface Counter {
    value(): int32;
    add(this: mut<this>, n: int32): void;
}

class Plain implements Counter {
    count: int32;
    constructor() { this.count = 0; }
    value(): int32 { return this.count; }
    add(this: mut<Plain>, n: int32): void { this.count += n; }
}

function twice<T extends Counter>(counter: mut<T>): void {
    counter.add(1);
    counter.add(2);
}

export function example(): int32 {
    let counter = new Plain();
    twice(counter);
    return counter.value();
}
```

`mut<Counter>` is a different thing. A function with such a parameter could put another class into the variable, so the variable has to be declared with the interface as its type.

```ts fails ACCESS02
interface Counter { add(this: mut<this>): void; }

class Plain implements Counter {
    count: int32;
    constructor() { this.count = 0; }
    add(this: mut<Plain>): void { this.count += 1; }
}

function step(counter: mut<Counter>): void { counter.add(); }

// ---
export function example(): void {
    let counter = new Plain();
    step(counter);
}
```

```errors
step(counter);
     ^ ACCESS02 A mutable argument must match the storage type exactly.
```

## Generic interfaces

```ts run example() = 10
interface Source<T> {
    more(): boolean;
    next(this: mut<this>): T;
}

class Down implements Source<int32> {
    left: int32;
    constructor(left: int32) { this.left = left; }

    more(): boolean { return this.left > 0; }

    next(this: mut<Down>): int32 {
        this.left -= 1;
        return this.left;
    }
}

function sum<S extends Source<int32>>(source: mut<S>): int32 {
    let total = 0;
    while (source.more()) total += source.next();
    return total;
}

export function example(): int32 {
    let source = new Down(5);
    return sum(source);       // 4 + 3 + 2 + 1 + 0
}
```

A class can implement several interfaces: `implements Shape, Source<int32>`. A bound can ask for several with `&`: `<T extends Shape & Source<int32>>`.

## Indexed

`Indexed<T>` is an interface of the language, for everything that has elements with a number.

```ts sketch
interface Indexed<T> {
    count(): uint32;
    at(position: uint32): borrow<T, this>;
}
```

Arrays, lists and slices implement it. A class that implements it can stand in a `for...of`.

```ts run example() = 66
class Pages implements Indexed<int32> {
    private readonly pages: int32[];
    constructor(pages: owned<int32[]>) { this.pages = move(pages); }
    count(): uint32 { return this.pages.count; }
    at(position: uint32): borrow<int32, this> { return this.pages[position]; }
}

function sum(items: Indexed<int32>): int32 {
    let total = 0;
    for (const item of items) total += item;
    return total;
}

export function example(): int32 {
    const list: int32[] = [1, 2, 3];
    return sum(new Pages([10, 20, 30])) + sum(list);
}
```

The loop asks for `count()` once, before the first round, and for `at(position)` in each round. If `at` throws, the loop ends with that error. The value is borrowed until the loop is left.

A list has `items.count` as before. `count()` and `at` exist only where the type is `Indexed<T>` or a type parameter with this bound. A slice can become an `Indexed<T>`, but it cannot be a type argument, because it has no size of its own.

## Interfaces that only work as bounds

A value of an interface type hides its class. Some methods need to know it: a method with its own type parameters, and a method that takes or returns `this` as a value.

```ts run example() = true
interface Comparable {
    same(other: this): boolean;
}

class Id implements Comparable {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
    same(other: Id): boolean { return this.n === other.n; }
}

function equal<T extends Comparable>(a: T, b: T): boolean { return a.same(b); }

export function example(): boolean {
    return equal(new Id(4), new Id(4));
}
```

`Comparable` is a bound. As the type of a value it is refused, because two `Comparable` values could be of different classes.

## Restrictions

- An interface has only methods. It has no fields and no code.
- An interface cannot extend another one. Ask for both with `&`.
- The class of an interface value cannot be found out again. Use a [union](unions.md) if you need that.
- Built-in capabilities such as `Copyable` look like interfaces. The compiler checks them itself. See [Copying and identity](../ownership/copying.md).
