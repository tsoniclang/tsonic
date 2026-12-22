# Values as type parameters

A type parameter can stand for a number or a boolean that the compiler knows.

```ts run [example(), 1] = [6, 1]
class Matrix<Rows extends comptime<uint32>, Cols extends comptime<uint32>> {
    size(): uint32 { return Rows * Cols; }
}

export function example(): uint32 {
    const m = new Matrix<2, 3>();
    return m.size();          // 6
}
```

`Rows extends comptime<uint32>` says that `Rows` is a `uint32`. Inside the class it can be used as a value.

`Matrix<2, 3>` and `Matrix<3, 2>` are different types. A function can ask for sizes that fit.

```ts fails CALL06
class Matrix<Rows extends comptime<uint32>, Cols extends comptime<uint32>> {}

// ---
function product<A extends comptime<uint32>, B extends comptime<uint32>, C extends comptime<uint32>>(
    left: Matrix<A, B>, right: Matrix<B, C>): Matrix<A, C> {
    return new Matrix<A, C>();
}

export function example(): void {
    const a = new Matrix<2, 3>();
    const b = new Matrix<3, 4>();
    const good = product(a, b);    // Matrix<2, 4>
    const bad = product(b, a);
}
```

```errors
const bad = product(b, a);
                       ^ CALL06 Generic arguments could not be determined consistently.
```

The sizes are found from the arguments. Nothing is checked when the program runs, because nothing is left to check.

## What can be given

A literal, a constant, or another such parameter.

```ts run example() = 64
import { FixedArray } from "tsonic/collections";

const side: uint32 = 8;
const cells: uint32 = side * side;

function count<N extends comptime<uint32>>(board: FixedArray<int8, N>): uint32 { return N; }

export function example(): uint32 {
    const board = new FixedArray<int8, cells>();
    return count(board);
}
```

Arithmetic does not go between the angle brackets. `Matrix<N + 1, N>` is an error; give the number a name first.

A constant inside a function works too.

```ts run example() = 3
import { FixedArray } from "tsonic/collections";

function count<N extends comptime<uint32>>(row: FixedArray<int32, N>): uint32 { return N; }

// ---
export function example(): uint32 {
    const size: uint32 = 3;
    const row = new FixedArray<int32, size>();
    return count(row);
}
```

## Booleans

A boolean parameter makes two versions of a type or function. A test on it is decided by the compiler, and the other branch is not in the output.

```ts run [example(), other()] = [1, 11]
function next<Fast extends comptime<boolean>>(n: int32): int32 {
    if (Fast) return n + 1;
    return n + 11;
}

export function example(): int32 { return next<true>(0); }
// ---
export function other(): int32 { return next<false>(0); }
```

Both branches still have to be correct code.

## Restrictions

- The value is an integer or a boolean. Strings, floating point numbers and objects are not possible.
- Two parameters are only the same size if they are the same name. `Matrix<A, B>` and `Matrix<A, C>` do not fit because `B` happens to equal `C`.
- A number that is known only when the program runs cannot be used in a type.
