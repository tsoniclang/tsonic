# Functions

Every parameter and the result of a function have a written type.

```ts run clamp(12, 0, 10) = 10
export function clamp(n: int32, low: int32, high: int32): int32 {
    if (n < low) return low;
    if (n > high) return high;
    return n;
}
```

A function without a result returns `void`. A function that never comes back returns `never`.

Every path has to return a value.

```ts fails BODY01
export function sign(n: int32): int32 {
    if (n < 0) return -1;
    if (n > 0) return 1;
}
```

```errors
}
^ BODY01 expected Int32 found Fallthrough A reachable path ends without returning a value.
```

## Parameters

A parameter can only be read, unless its type says otherwise.

| Type | The function can |
| --- | --- |
| `T` | read the caller's value |
| `mut<T>` | read and change the caller's value |
| `owned<T>` | keep the value, which the caller gives up |

This is the main idea of the language and has [its own chapter](ownership.md).

Every call gives every argument. There are no optional, default or rest parameters. Two functions with the same name can do this job; see [Overloads](overloads.md).

```ts run [area(3), area(3, 4)] = [9, 9]
function rectangle(width: int32, height: int32): int32 { return width * height; }
function rectangle(side: int32): int32 { return rectangle(side, side); }
// ---
export function area(side: int32): int32 { return rectangle(side); }
```

## The order of evaluation

Arguments are evaluated from left to right, each one once. The same is true of the parts of any expression.

## Arrow functions

An arrow function is a value. Its type is written as in TypeScript.

```ts run example() = 21
function twice(n: int32, change: (n: int32) => int32): int32 {
    return change(change(n));
}

export function example(): int32 {
    const add = (n: int32): int32 => n + 3;
    return twice(5, add) + twice(1, n => n * 3) + 1;
}
```

The types of `n => n * 3` come from the place where it is used. If there is no such place, write them.

```ts fails ARROW01
export function example(): void {
    const triple = n => n * 3;
}
```

```errors
const triple = n => n * 3;
               ^ ARROW01 Provide a compatible callable type for this arrow function.
```

An arrow function can use the variables around it. What it may do with them is described in [Closures](closures.md).

A function can be passed by its name.

```ts run example() = 16
function square(n: int32): int32 { return n * n; }

function twice(n: int32, change: (n: int32) => int32): int32 {
    return change(change(n));
}
// ---
export function example(): int32 {
    return twice(2, square);
}
```

## Return on the same line

The value of a `return` starts on the same line. JavaScript would read the following as `return;` and drop the value. Tsonic reports it.

```ts fails SYN12
export function example(): int32 {
    return
        42;
}
```

```errors
42;
^ SYN12 Start the return value on the same line as return, or write return; for a bare return.
```

## Restrictions

- Functions are declared at the top of a module. Inside a function, use an arrow function.
- An arrow function has no type parameters of its own.
- `function` cannot be used as an expression.
- The type of a parameter or result is never guessed from the body.
