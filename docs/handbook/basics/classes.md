# Classes

A class has fields, constructors, methods, static functions and constants.

```ts run example() = 12
class Rectangle {
    readonly width: int32;
    readonly height: int32;

    constructor(width: int32, height: int32) {
        this.width = width;
        this.height = height;
    }

    area(): int32 { return this.width * this.height; }

    static square(side: int32): Rectangle { return new Rectangle(side, side); }
}

export function example(): int32 {
    const shape = new Rectangle(3, 4);
    return shape.area();
}
```

A pattern takes public fields out of an object by their names. See [Several names from one value](variables.md#several-names-from-one-value).

```ts run example() = 34
class Rectangle {
    readonly width: int32;
    readonly height: int32;
    constructor(width: int32, height: int32) { this.width = width; this.height = height; }
}

export function example(): int32 {
    const { width, height: rows } = new Rectangle(3, 4);
    return width * 10 + rows;
}
```

## The constructor sets every field

Each path through the constructor must give every field a value.

```ts fails FIELD01
export class Rectangle {
    width: int32;
    height: int32;

    constructor(width: int32) {
        this.width = width;
    }
}
```

```errors
}
^ FIELD01 Initialize every field on each successful constructor path.
```

Until all fields are set, the object is not complete. The constructor can read the fields that are set, and cannot call a method or pass `this` to anything.

```ts fails FIELD03 FIELD01
class Rectangle {
    width: int32;
    height: int32;

    constructor(side: int32) {
        this.width = side;
        this.height = this.area();
    }

    area(): int32 { return this.width * this.width; }
}

export function example(): int32 { return new Rectangle(2).height; }
```

```errors
this.height = this.area();
              ^ FIELD03 The receiver is unavailable or would escape before initialization.
}
^ FIELD01 Initialize every field on each successful constructor path.
```

A class without fields does not need a constructor.

A constructor stores a parameter that is not a simple value by taking it with `owned<T>`.

```ts run example() = 5
class Engine {
    power: int32;
    constructor(power: int32) { this.power = power; }
}

class Car {
    engine: Engine;
    constructor(engine: owned<Engine>) { this.engine = move(engine); }
}

export function example(): int32 {
    const car = new Car(new Engine(5));
    return car.engine.power;
}
```

## Several constructors

A class can have several constructors if their parameters differ. `new` picks one, as a call does for [functions with one name](../types/overloads.md).

```ts run [example(), other()] = [90, 105]
class Duration {
    readonly minutes: int32;
    constructor(minutes: int32) { this.minutes = minutes; }
    constructor(hours: int32, minutes: int32) { this.minutes = hours * 60 + minutes; }
}

export function example(): int32 { return new Duration(90).minutes; }
export function other(): int32 { return new Duration(1, 45).minutes; }
```

Each constructor sets every field by itself, and none calls another one. Put what they share into a function.

```ts fails FIELD01
export class Duration {
    readonly minutes: int32;
    readonly text: string;
    constructor(minutes: int32) { this.minutes = minutes; this.text = ""; }
    constructor(text: string) { this.text = text; }
}
```

```errors
constructor(text: string) { this.text = text; }
                                              ^ FIELD01 Initialize every field on each successful constructor path.
```

`private` applies to one constructor. A private one can be used by the static functions of the class, and `new` outside of the class does not see it.

## Methods

A method can read its object. To change it, the method declares `this`.

```ts run example() = 3
class Counter {
    private count: int32;
    constructor() { this.count = 0; }

    value(): int32 { return this.count; }
    add(this: mut<Counter>, n: int32): void { this.count += n; }
}

export function example(): int32 {
    let counter = new Counter();
    counter.add(1);
    counter.add(2);
    return counter.value();
}
```

`this` is not an argument of the call. The calls look as usual.

Several methods can have one name if their parameters differ. A call picks one, as for [functions](../types/overloads.md).

```ts run example() = "a, 7"
class Line {
    private text: string;
    constructor(text: string) { this.text = text; }

    add(this: mut<Line>, next: string): void { this.text += ", " + next; }
    add(this: mut<Line>, next: int32): void { this.text += `, ${next}`; }
    value(): string { return this.text; }
}

export function example(): string {
    let line = new Line("a");
    line.add(7);
    return line.value();
}
```

A method always belongs to an object. `const f = counter.value` is an error; write `() => counter.value()`.

## Access

Members are public. `private` limits a member to the class, including other objects of the same class. `readonly` allows a field to be set only in the constructor. What is in the field cannot be changed later either: a method can read a `readonly` list or map, and cannot add to it. Leave `readonly` out for such a field.

```ts fails FIELD06
class Point {
    readonly x: int32;
    constructor(x: int32) { this.x = x; }
}

export function example(): int32 {
    let point = new Point(1);
    point.x = 2;
    return point.x;
}
```

```errors
point.x = 2;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

If every constructor is `private`, only code inside the class can make an object. A static function can make the first one, and an instance method can make another.

```ts run [example(150), example(30)] = [null, 30]
class Percent {
    readonly value: int32;
    private constructor(value: int32) { this.value = value; }

    static from(value: int32): Percent | null {
        if (value < 0 || value > 100) return null;
        return new Percent(value);
    }
}

export function example(value: int32): int32 | null {
    const percent = Percent.from(value);
    return percent === null ? null : percent.value;
}
```

## Constants

A constant can stand in a class. It begins with `static readonly`, has its value there, and is read by the name of the class.

```ts run example(2.0) = 25.0
class Circle {
    static readonly PI: float64 = 3.125;
    static readonly TAU = Circle.PI * 2.0;
    private static readonly factor: float64 = 2.0;

    static size(radius: float64): float64 { return Circle.TAU * radius * Circle.factor; }
}

export function example(radius: float64): float64 {
    return Circle.size(radius);
}
```

It is a constant like one of the module: the compiler works out the [value](../compile-time/comptime.md), the type can be left out, and it can be a size, as in `uint8[Packet.size]`. An object does not have it, so `circle.PI` is an error. Other static fields do not exist.

## A class is a value

An object of a class is a value, as a number is. A field of a class type holds the whole object and not a reference to it. Two variables never share one object by accident. [Copying and identity](../ownership/copying.md) explains what assignment does and what `@reference` changes.

Because of this, a class cannot contain itself.

```ts fails SIG06
export class Person {
    parent: Person | null;
    constructor() { this.parent = null; }
}
```

```errors
parent: Person | null;
        ^ SIG06 This type contains a recursive path with no finite storage layout.
```

Use a position in a list, or a [`Shared`](../concurrency/shared.md) handle.

## Restrictions

- There is no `extends`. Put the common part in a field, or describe it with an [interface](../types/interfaces.md).
- Two constructors with the same parameter types are an error. Use a static function for the second one.
- Fields are set in the constructor and not in their declaration.
- There are no getters, setters or static blocks, and a static field is always a [constant](#constants).
- There are no class expressions.
- `===` does not compare the fields of two objects. Write a method.
