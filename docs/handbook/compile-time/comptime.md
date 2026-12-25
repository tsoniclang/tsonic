# Running code in the compiler

`comptime(expression)` evaluates an expression while the program is compiled. The output contains only the result.

```ts run example() = 144
function square(n: uint32): uint32 { return n * n; }

export function example(): uint32 {
    return comptime(square(12));    // the output contains 144
}
```

The function is an ordinary one. It can have loops, variables and calls, and it can also be used when the program runs.

```ts run example(5) = 32
function powers(): uint32[8] {
    let table = new uint32[8]();
    let value: uint32 = 1;
    for (let i: uint32 = 0; i < 8; i += 1) {
        table[i] = value;
        value *= 2;
    }
    return move(table);
}

const table: uint32[8] = powers();

export function example(i: uint32): uint32 {
    return table[i];
}
```

The value of a module constant is always worked out by the compiler, so `comptime` is not needed there.

## Where it helps

- Tables that would otherwise be written by hand or by a script.
- Sizes of [fixed arrays](../collections/arrays.md) and other [values in types](static.md).
- Work with the [structure of a type](ast.md), such as the names of its fields, and [functions made from it](code.md).
- Checks. If a thrown error escapes, compilation stops. The message tells you which check failed.

```ts fails CONST04
function channels(count: uint32): uint32 {
    if (count > 8) throw new Error("at most 8 channels");
    return count;
}

// ---
const inputs: uint32 = channels(12);

export function example(): uint32 { return inputs; }
```

```errors
const inputs: uint32 = channels(12);
      ^ CONST04 found Throw A required compile-time evaluation failed. at most 8 channels
```

The first line names the constant or the `comptime` expression. When a particular application of a generic function fails, it names the call that selected it. The related places lead to the failing operation. Messages longer than 120 characters are shortened with `…`.

## The same rules

The compiler follows the same rules as the running program. An `int32` wraps, a `float32` is rounded to 32 bits, and objects are cleaned up in the same order. There is no separate language for compile time.

## What it cannot do

Code that runs in the compiler has no outside world.

```ts fails CONST03
function read(n: int32): int32 { return n; }

export function example(n: int32): int32 {
    return comptime(read(n));    // n is known only when the program runs
}
```

```errors
return comptime(read(n));    // n is known only when the program runs
       ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant. It uses a value that is known only when the program runs.
```

- It cannot use parameters of the function around it, or variables that can change. It can use a `const` whose value the compiler knows.
- It cannot call external functions: no files, no clock, no network.
- It cannot use `await` or `yield`.
- The result must be plain data: numbers, booleans, strings, `null`, arrays, lists, and classes made of these. A closure, a borrow, a `@reference` object or a value with `@drop` cannot be a result.

The work is limited. A loop without an end is reported as an error instead of stopping the compiler.

## Constants of a function

A request can read a `const` of the function around it. If the type of the constant is a union, the compiler knows which member the value is.

```ts run example() = 9
function square(n: uint32): uint32 { return n * n; }

export function example(): uint32 {
    const side: uint32 | null = 3;
    if (side === null) return 0;
    return comptime(square(side));
}
```

A request always runs, also in a place that the program never reaches. A test around it only says which member is allowed. Put the test into the request if the value can be another one.

```ts fails CONST03
function square(n: uint32): uint32 { return n * n; }

// ---
export function example(): uint32 {
    const side: uint32 | null = null;
    if (side === null) return 0;
    return comptime(square(side));
}
```

```errors
return comptime(square(side));
                       ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant. The tested value is null here.
```

```ts run example() = 0
function square(n: uint32): uint32 { return n * n; }

export function example(): uint32 {
    const side: uint32 | null = null;
    return comptime(side === null ? 0 : square(side));
}
```

A constant that is used as a static argument has one more limit. The compiler works out its value by itself, without the tests around it, because it needs the value before it checks the body. Here it does not know that `side` is a number, so `area` has no value for `width<area>`:

```ts fails KIND03
function width<N extends comptime<uint32>>(): uint32 { return N; }
function square(n: uint32): uint32 { return n * n; }

// ---
export function example(): uint32 {
    const side: uint32 | null = 3;
    if (side === null) return 0;
    const area: uint32 = comptime(square(side));
    return width<area>();
}
```

```errors
return width<area>();
             ^ KIND03 Supply a compile-time value of the required type.
```

With the test in the request it has one:

```ts run example() = 9
function width<N extends comptime<uint32>>(): uint32 { return N; }
function square(n: uint32): uint32 { return n * n; }

export function example(): uint32 {
    const side: uint32 | null = 3;
    const area: uint32 = comptime(side === null ? 0 : square(side));
    return width<area>();
}
```

An arrow function does not capture what only a request in it reads. The compiler has already run the request.

## Knowing and running

The compiler also follows simple constants by itself, without `comptime`: literals, constants made from them, and arithmetic on these. That is why a wrong constant index is found at once.

```ts fails INDEX01
export function example(row: int32[4]): int32 {
    const last: uint32 = 2 + 2;
    return row[last];
}
```

```errors
return row[last];
           ^ INDEX01 expected 4 found 4 The index is outside the collection bounds.
```

It does not call functions for this purpose unless you ask with `comptime`.
