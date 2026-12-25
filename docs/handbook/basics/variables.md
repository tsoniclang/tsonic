# Variables

`const` declares a variable that keeps its value. `let` declares one that can change.

```ts run example() = 6
export function example(): int32 {
    const step = 2;
    let total = 0;
    while (total < 5) total += step;
    return total;             // 6
}
```

## Types

The type is taken from the value. Write it when you want another one.

```ts run example() = 300
export function example(): uint32 {
    const width: uint32 = 100;    // without the type it would be int32
    let sum: uint32 = 0;
    sum += width * 3;
    return sum;
}
```

The type of a variable never changes. A variable that can be empty has to say so.

```ts fails BODY02
export function example(): void {
    let last = 5;
    last = null;
}
```

```errors
last = null;
       ^ BODY02 expected int32 found null The value does not have the type that this place asks for.
```

```ts run example() = null
export function example(): int32 | null {
    let last: int32 | null = 5;
    last = null;
    return last;
}
```

## Giving the value later

A `let` with a type can be declared without a value. The compiler checks that every path has given it one before it is read.

```ts run [sign(-3), sign(8)] = [-1, 1]
export function sign(n: int32): int32 {
    let result: int32;
    if (n < 0) result = -1;
    else result = 1;
    return result;
}
```

```ts fails LOCAL01
export function sign(n: int32): int32 {
    let result: int32;
    if (n < 0) result = -1;
    return result;
}
```

```errors
return result;
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

There is no default value. Reading a variable too early is an error of the compiler and never gives `undefined`.

## Scope

A variable exists from its declaration to the end of its block. An inner block can declare the same name again. The outer variable is not touched.

```ts run example() = 1
export function example(): int32 {
    const n = 1;
    if (n === 1) {
        const n = 2;
        const twice = n * 2;
    }
    return n;                 // 1
}
```

A value that needs [cleanup](../failure/cleanup.md) is cleaned up when its variable goes out of scope.

## `const` covers the whole value

In TypeScript a `const` object can still be changed through its fields. In Tsonic it cannot.

```ts fails ACCESS01
class Point {
    x: int32;
    constructor(x: int32) { this.x = x; }

    shift(this: mut<Point>): void { this.x += 1; }
}

export function example(): void {
    const point = new Point(1);
    point.shift();
}
```

```errors
point.shift();
^ ACCESS01 This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

The value of a `const` can still be [moved](../ownership/ownership.md#taking) to a new owner, because that ends the variable.

## Names for places

A variable can also stand for a place that belongs to something else. Its type is `borrow<T>` for reading or `mut<T>` for changing.

```ts run example() = 11
class Point {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32) { this.x = x; this.y = y; }
}

export function example(): int32 {
    let point = new Point(1, 2);
    let x: mut<int32> = point.x;
    x += 10;
    return point.x;           // 11
}
```

Here `x` is another name for the field `point.x`, not a copy. See [Owning, reading and changing](../ownership/ownership.md).

## Several names from one value

A pattern on the left gives names to the parts of a value. Braces take fields of a record or a class by their names. Brackets take elements of an array, a list or a slice by their positions.

```ts run example() = 37
class Size {
    width: int32;
    height: int32;
    label: string | null;
    constructor(width: int32, height: int32) { this.width = width; this.height = height; this.label = null; }
}

export function example(): int32 {
    const { width, height: rows, label = "none" } = new Size(4, 7);
    const [first, , ...others] = [1, 2, 3, 4];
    if (label !== "none" || others.count !== 2) return 0;
    return (first + 2) * 10 + rows;    // 37
}
```

- `height: rows` gives the field `height` the name `rows`. A pattern can stand there too: `{ size: { width } }`.
- `= "none"` is the value if the field is `null`, or if a list has no element at this position. It is evaluated only then. If the part is always there, a default is an error.
- `...others` is a new list with the remaining elements, or a record with the remaining public fields. It owns them, so the right side must be a new value or one that you move.
- `const [n, name] = [1, "one"];` makes no array, so the values can have different types. All of them are evaluated before `n` has its value.
- A gap in brackets skips a position. A fixed array must have that position. A list needs only the positions that you read without a default. So `const [n, , ] = xs;` works for a list of one element.

The parts of a place that belongs to something else stay there. With `const` each name gets a copy if the type is copied implicitly, and otherwise a loan for reading. With `let` each part must allow an implicit copy. A new value is taken apart, and each name owns its part. To take a variable apart, move it: `const { name } = move(user);`.

```ts fails PATTERN03
class User {
    name: string;
    age: int32;
    constructor(name: string, age: int32) { this.name = name; this.age = age; }
}

export function example(user: User): void {
    const { name, ...others } = user;
}
```

```errors
const { name, ...others } = user;
              ^ PATTERN03 This value cannot be taken apart, because its parts belong together or to something else.
```

A union has to be narrowed first, and a class with `@drop`, `@finish`, `@reference` or a field that borrows is never taken apart. Its fields can be read by a pattern while it stays in one piece.

### Values for variables that exist

An assignment can have a pattern on the left too. A pattern with braces stands in parentheses, because a statement that begins with `{` is a block.

```ts run example() = 2134
export function example(): int32 {
    let a = 1;
    let b = 2;
    [a, b] = [b, a];                      // 2 and 1
    let row: int32[] = [0, 0];
    ({ x: row[0], y: row[1] } = { x: 3, y: 4 });
    return a * 1000 + b * 100 + row[0] * 10 + row[1];
}
```

All parts are there before the first variable gets one. Then the places on the left are evaluated and written from left to right. A part that is not copied implicitly has to be moved: `[a, b] = [move(b), move(a)]`.

## Restrictions

- `var` does not exist.
- One declaration declares one variable, or the parts of one value.
- Assignment is a statement. `a = b = 0` and `if (x = next())` are errors.
- A module has only constants. See [Modules and programs](modules.md).
