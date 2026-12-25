# List of types

## Built in

| Type | Values | Size |
| --- | --- | --- |
| `int8` `int16` `int32` `int64` | Whole numbers with a sign | 1, 2, 4, 8 bytes |
| `uint8` `uint16` `uint32` `uint64` | Whole numbers from 0 | 1, 2, 4, 8 bytes |
| `float32` `float64` | Floating point numbers, IEEE 754 | 4, 8 bytes |
| `boolean` | `true` and `false` | |
| `string` | Text that does not change | |
| `null` | No value. Also written `undefined`. | |
| `void` | The result of a function that returns nothing | |
| `never` | The result of a function that does not return | |

The size is the size in memory where the platform lets the compiler choose. The range and the arithmetic are the same everywhere. See [Numbers](../basics/numbers.md).

## Made from other types

| Written | Meaning | Chapter |
| --- | --- | --- |
| `A \| B` | One of several types | [Unions](../types/unions.md) |
| `{ a: A, b: B }` | An object with exactly these fields | [Objects without a class](../types/records.md) |
| `(n: A) => B` | A function | [Functions](../basics/functions.md) |
| `Box<A>` | A generic class with its argument | [Generics](../types/generics.md) |
| `A & B` | Both requirements, only in a bound. These can be interfaces, fields and capabilities | [Interfaces](../types/interfaces.md) |
| `type Name<T> = …` | Another name for a type | [Type functions](../types/type-constructors.md) |

## How a value is passed

These are not types of values. They say how a value is given to a function, a result or a field.

| Written | Meaning | Chapter |
| --- | --- | --- |
| `mut<T>` | Access for reading and changing | [Ownership](../ownership/ownership.md) |
| `owned<T>` | The parameter takes the value | [Ownership](../ownership/ownership.md) |
| `borrow<T>` | Access for reading, for results, fields and local variables | [Returning a place](../ownership/places.md) |
| `borrow<T, a \| b>` | The same, with its origin | [Origins](../ownership/origins.md) |
| `origins<T, a>` | A value that holds something borrowed from `a` | [Origins](../ownership/origins.md) |

## Bounds

After `extends` in a list of type parameters:

| Bound | The argument |
| --- | --- |
| An interface | implements it |
| `{ width: int32 }` | has the named [public fields](../types/records.md#fields-as-a-bound) |
| `int32 \| float64` | is one of the [numeric types](../types/generics.md#numbers-of-several-types) |
| `Movable` | can be moved |
| `Copyable` | can be copied with `copy` |
| `ImplicitlyCopyable` | is copied by assignment |
| `Sendable`, `Shareable` | can be used by [other threads](../concurrency/threads.md) |
| `typefn<N>` | is a [type function](../types/type-constructors.md) with `N` parameters |
| `typefn<[A, _]>` | is a type function with a bound for each parameter, and `_` for none |
| `comptime<T>` | is a [value](../compile-time/static.md) of the integer type or boolean `T` |

A class can claim `Copyable` and `ImplicitlyCopyable` with `implements`. The compiler decides about the others.

## Types of the language

`T[N]`, `T[]`, `Slice`, `Index`, `Indexed`, `Position`, `Map`, `Set`, `Shared`, `Weak`, `Atomic`, `Mutex`, `RegExp`, `Match`, `Error`, `Unknown`, `Task`, `Sequence` and `AsyncSequence`. See [Names of the language](library.md).

## Classes and records

Two classes are the same if they are the same declaration with the same arguments. Two classes with equal fields are different. The type of an [object without a class](../types/records.md) is its fields, so two of these are the same if their fields are. A type alias is only another name for its type.
