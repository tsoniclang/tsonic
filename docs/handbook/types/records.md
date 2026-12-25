# Objects without a class

An object literal makes a value with exactly the fields that are written. Its type is a **record**: the names of the fields and their types.

```ts run example() = "Mira is 55"
export function example(): string {
    const person = { name: "Mira", age: 55 };     // { name: string, age: int32 }
    return `${person.name} is ${person.age}`;
}
```

## Record types

`type` gives a record type a name. It makes no new type: two record types are the same if they have the same fields with the same types, in any order and in any module.

```ts run example() = 7
type Point = { x: int32, y: int32 };

function sum(point: Point): int32 { return point.x + point.y; }

export function example(): int32 {
    const x: int32 = 3;
    return sum({ y: 4, x });      // `x` is short for `x: x`
}
```

A field more, a field less, or another type of a field makes another type. A literal has to have exactly the fields that are expected.

```ts fails RECORD01
type Point = { x: int32, y: int32 };

export function example(): Point {
    return { x: 1 };
}
```

```errors
return { x: 1 };
       ^ RECORD01 "y" The fields of a literal are not those of the expected record. The finding names the field that is missing or too much.
```

Without an expected type each value has the type that it has alone: `55` is an `int32`. `{ size: uint8(5) }` says something else.

## A record is a value

A record has one owner, like an object of a class. It is copied by assignment if all its fields are, and has to be moved or copied by name otherwise. It changes only through `let` or `mut`.

```ts run example() = 1
export function example(): int32 {
    const a = { x: 1, y: 2 };
    let b = a;
    b.x = 10;
    return a.x;
}
```

A record has no methods, implements no [interface](interfaces.md) and cannot be compared with `===`. Use a class if values need any of these, or if two types with the same fields must not be mixed up.

## The fields of another value

`...` before a record or an object of a class puts its public fields into the literal. A field that is written after it replaces the one with the same name. The result is a new record.

```ts run example() = "Mira is 56, Mira is 55"
type Person = { name: string, age: int32 };

function older(person: Person): Person {
    return { ...person, age: person.age + 1 };
}

export function example(): string {
    const mira = { name: "Mira", age: 55 };
    const next = older(mira);
    return `${next.name} is ${next.age}, ${mira.name} is ${mira.age}`;
}
```

- The literal has exactly the fields that are expected, as every other literal. Without an expected type fields can be added: `{ ...person, floor: 5 }`.
- The fields are copied if they are copied by themselves. Otherwise the value is given away as a whole, as in `{ ...move(person), age: 56 }`, or the field gets a value of its own after the `...`. A field that is replaced needs no copy.
- Of a class only the public fields are taken. The result is a record and no object of the class.
- A field written before a `...` that also gives it is RECORD01. If two sources give the same name, write the replacement after both of them, as in `{ ...a, ...b, id: 5 }`. Otherwise this too is RECORD01.

```ts fails RECORD01
type Point = { x: int32, y: int32 };

export function example(): Point {
    const place = { x: 1, y: 2, name: "door" };
    return { ...place, x: 5 };
}
```

```errors
return { ...place, x: 5 };
            ^ RECORD01 "name" The fields of a literal are not those of the expected record. The finding names the field that is missing or too much.
```

To leave a field out, take it away with a pattern first: `const { name, ...point } = move(place);`.

## Names for the fields

A pattern takes fields out of a record by their names. `...others` collects the rest in a new record.

```ts run example() = 60
export function example(): int32 {
    const { name, ...others } = { name: "Mira", age: 55, floor: 5 };
    if (name !== "Mira") return 0;
    return others.age + others.floor;
}
```

The rules are in [Several names from one value](../basics/variables.md#several-names-from-one-value).

## Asking for fields

`is<T>` asks which members of a union match the [type pattern](patterns.md). `has<{ … }>` asks for every member that has at least these public fields with these types, whether it is a record or a class.

```ts run [example(0), example(1), example(2)] = [9, 30, 0]
class Cat {
    age: int32;
    lives: int32;
    constructor(age: int32, lives: int32) { this.age = age; this.lives = lives; }
}

function ageOf(value: Cat | { name: string, age: int32 } | string): int32 {
    if (has<{ age: int32 }>(value)) return value.age;
    return 0;
}

export function example(n: int32): int32 {
    if (n === 0) return ageOf(new Cat(9, 7));
    if (n === 1) return ageOf({ name: "Mira", age: 30 });
    return ageOf("nobody");
}
```

The compiler knows which members fit. While the program runs, nothing looks for fields. A question whose answer is already known is an error, because the name or the type in it is wrong, or the question is not needed.

```ts fails SHAPE01
export function example(value: { x: int32 } | string): boolean {
    return has<{ y: int32 }>(value);
}
```

```errors
return has<{ y: int32 }>(value);
           ^ SHAPE01 "Never" The answer of this has is known: no member of the value has these fields, or every member has them.
```

## Fields as a bound

A type parameter can ask for fields. Records and classes fit if they have them.

```ts run example() = "Mira, Tom"
class Cat {
    name: string;
    constructor(name: owned<string>) { this.name = move(name); }
}

function label<T extends { name: string }>(value: T): string {
    return copy(value.name);
}

export function example(): string {
    const cat = new Cat("Tom");
    return `${label({ name: "Mira", age: 55 })}, ${label(cat)}`;
}
```

The function can read these fields. It cannot change them or move them out.

## Restrictions

- There is no empty record, and no optional or `readonly` field. A field that may have no value has a type with `null`.
- Computed names and names in quotes are not possible in a literal.
- A record type cannot contain itself, not even through a list. Use a class for that.
