# Functions

Every parameter of a function has a written type. So has the result of an exported function.

```ts run clamp(12, 0, 10) = 10
export function clamp(n: int32, low: int32, high: int32): int32 {
    if (n < low) return low;
    if (n > high) return high;
    return n;
}
```

A function without a result returns `void`. A function that never comes back returns `never`.

An input can be a [pattern](variables.md#several-names-from-one-value). It keeps its type, and the names are those of its parts.

```ts run example() = 12
function area({ width, height = 1 }: { width: int32, height: int32 | null }): int32 {
    return width * height;
}

export function example(): int32 {
    return area({ width: 3, height: 4 });
}
```

In an interface and in a function type an input has a name.

In a function with a result, every path that returns has to give a value.

```ts fails BODY01
export function sign(n: int32): int32 {
    if (n < 0) return -1;
    if (n > 0) return 1;
}
```

```errors
}
^ BODY01 expected int32 found Fallthrough A reachable path ends without returning a value.
```

To return a local variable of a type that has no implicit copy, write `return move(list);`. See [Giving a result back](../ownership/ownership.md#giving-a-result-back).

## The type of the result

Most functions that are not exported can leave out the result type. It is then the type of the values that the function returns. If they have different types, it is the union of them.

```ts run example() = 56
function load(full: boolean) {
    if (full) return { name: "jeswin", age: 55 };
    return null;
}

export function example(): int32 {
    const person = load(true);          // { name: string, age: int32 } | null
    return person === null ? 0 : person.age + 1;
}
```

Either every way through the function gives a value, or none does.

```ts fails RESULT02
function sign(n: int32) {
    if (n < 0) return -1;
    if (n > 0) return 1;
}

export function example(): void { sign(3); }
```

```errors
}
^ RESULT02 Some ways through the function give a value and others end without one. Write the result, or give a value on every way.
```

The result has to be written for

- exported functions, public methods, the methods of an interface and `main`,
- functions that share a name with another one, and generators,
- one function in a cycle when its result depends on itself,
- a result that is [borrowed](../ownership/origins.md) or holds something borrowed.

## Parameters

A parameter can only be read, unless its type says otherwise.

| Type | The function can |
| --- | --- |
| `T` | read the caller’s value if the result depends on this input or the type has no [implicit copy](../ownership/ownership.md#inside-one-statement). Otherwise read a copy |
| `mut<T>` | read and change the caller's value |
| `owned<T>` | take a value of its own, which the caller makes, copies or moves |

This is the main idea of the language and has [its own chapter](../ownership/ownership.md).

Every call gives every argument. There are no optional parameters and no defaults. Two functions with the same name can do this job; see [Overloads](../types/overloads.md).

```ts run [area(3), area(3, 4)] = [9, 9]
function rectangle(width: int32, height: int32): int32 { return width * height; }
function rectangle(side: int32): int32 { return rectangle(side, side); }

export function area(side: int32): int32 { return rectangle(side); }
```

## Any number of arguments

The last parameter can have `...` before its name. It is an array, and a call writes its elements one by one:

```ts run [none(), some(), all()] = [0, 6, 9]
function sum(...values: Slice<int32>): int32 {
    let total = 0;
    for (const value of values) total += value;
    return total;
}

export function none(): int32 { return sum(); }
export function some(): int32 { return sum(1, 2, 3); }

export function all(): int32 {
    const list: int32[] = [4, 5];
    return sum(...list);
}
```

`...` in the call gives an array that exists. Nothing is copied. It is then the only argument for this parameter.

- The type is `Slice<T>`, `T[]` or `T[N]`, or `owned<T[]>` or `owned<T[N]>` if the function keeps the values. Prefer `Slice<T>`. A `T[]` makes a list for each call.
- With `T[N]` the call has to have `N` such arguments. If `N` is a [type parameter](../compile-time/static.md), the compiler can infer it from their count.
- Functions, methods, static functions and constructors can have it, also [without a body](../libraries/external.md), and so can the methods of an interface. An arrow function cannot.
- The array ends with the call, so the function cannot return a part of it to its caller, except of an array that was given with `...`.
- A function that is stored as a value takes the array itself: `const f: (values: Slice<int32>) => int32 = sum;`.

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

The types of `n => n * 3` come from the place where it is used. If there is no such place, write the type of the parameter. The type of the result comes from the body.

```ts fails ARROW01
export function example(): void {
    const triple = n => n * 3;
}
```

```errors
const triple = n => n * 3;
               ^ ARROW01 Provide a compatible callable type for this arrow function.
```

An arrow function can leave out the last inputs that its place gives it.

```ts run example() = 33
function sum(numbers: int32[], value: (n: int32, index: uint32) => int32): int32 {
    let total = 0;
    for (let i: uint32 = 0; i < numbers.count; i += 1) total += value(numbers[i], i);
    return total;
}

export function example(): int32 {
    return sum([4, 5, 6], n => n) + sum([4, 5, 6], (n, i) => n + int32(i));
}
```

A value that is left out is released at the end of the function, as if it had a name. Only an arrow function that stands there can do this. A function that is passed by its name needs the same inputs as its place: write `n => parse(n)` instead of `parse`.

An arrow function can use the variables around it. What it may do with them is described in [Closures](../ownership/closures.md).

A function can be passed by its name.

```ts run example() = 16
function square(n: int32): int32 { return n * n; }

function twice(n: int32, change: (n: int32) => int32): int32 {
    return change(change(n));
}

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
- The type of a parameter is never guessed from the body.
