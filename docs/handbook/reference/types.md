---
title: "List of types"
description: "Look up the spelling of a type and the values it can hold. A type written after a colon can also tell the compiler how to read a literal."
spec: ["LANGUAGE.md", "VALUES.md", "OWNERSHIP.md", "GENERICS.md", "RESOURCES.md"]
---

## Choose a scalar type

| Type | Example | Meaning |
| --- | --- | --- |
| `int8`, `int16`, `int32`, `int64`, `int128` | `const delta: int16 = -150` | [Signed integers](../basics/numbers.md) with the indicated number of bits |
| `uint8`, `uint16`, `uint32`, `uint64`, `uint128` | `const channel: uint8 = 255` | [Unsigned integers](../basics/numbers.md) starting at zero |
| `float16`, `bfloat16`, `float32`, `float64` | `const mass: float64 = 2.5` | [Binary floating-point numbers](../basics/numbers.md#measure-a-fraction) |
| `boolean` | `const ready = true` | [True or false](../basics/comparisons.md) |
| `string` | `const city = "Pune"` | [Immutable text](../basics/strings.md) |
| `null` | `const seat: int32 \| null = null` | The type of [absence](../basics/absence.md) |

A number without a point or exponent usually starts as `int32`. A point or exponent gives `float64`. Keep a type on a value that needs a specific range.

```ts {file="measurement.ts" call='describe()' gives='"Row 3, 1.5 kg"'}
export function describe(): string {
    const row: uint8 = 3;
    const mass: float32 = 1.5;
    return `Row ${row}, ${mass} kg`;
}
```

## Describe a group of values

| Form | Example | Meaning |
| --- | --- | --- |
| Record | `{ code: string, cents: int32 }` | Exactly the [named fields](../types/records.md) |
| Union | `string \| int32` | One of the [listed alternatives](../types/unions.md) |
| Parenthesized type | `(string \| int32)[]` | A list whose entries may have different types |
| Class | `Invoice` | An instance of a [particular declaration](../types/classes.md) |
| Interface | `Price` | A [value](../types/interface-values.md) whose class implements the requirement |
| Generic application | `Box<string>` | A [declaration with its arguments supplied](../generics/classes.md) |
| Named scalar | `type Month = uint8 & where<isMonth, _>` | [An explicit conversion](../generics/where.md#name-a-checked-scalar) checks entry and preserves the base representation |
| Alias | `type Cents = int32` | A [second name](../types/aliases.md) for exactly the same type |

Two records with the same field names and types are interchangeable. For two classes the declarations and arguments must agree. An alias keeps the identity of the underlying type.

```ts {file="prices.ts" call='total()' gives='175'}
type Cents = int32;
type Item = { code: string, price: Cents };

export function total(): Cents {
    const tea: Item = { price: 125, code: "T" };
    const bun = { code: "B", price: 50 };
    const items: Item[] = [tea, bun];
    return items[0].price + items[1].price;
}
```

## Choose storage or a view

| Type | Example | Use |
| --- | --- | --- |
| `T[N]` | `uint8[4]` | [Fixed array](../collections/arrays.md) of exactly four bytes. A named size must fit `uint32`. |
| `T[R][C]` | `float64[2][3]` | [Two rows](../collections/rows.md) of three numbers |
| `T[]` | `string[]` | [List](../collections/lists.md) with a changing count |
| `Slice<T>` | `Slice<int32>` | [Borrowed range](../collections/slices.md) within existing storage |
| `Index<N>` | `Index<4>` | [Position known to fit](../collections/indexes.md) a length of four |
| `Map<K, V>` | `Map<string, int32>` | [Values by key](../collections/maps.md) |
| `Set<K>` | `Set<string>` | [Distinct keys](../collections/sets.md) |

An array or list owns its elements. A slice borrows them. The brackets in `int32[][2]` describe a list of pairs, while `int32[2][]` describes two lists.

```ts {file="pairs.ts" call='size()' gives='3'}
export function size(): uint32 {
    const pairs: int32[][2] = [[10, 20], [30, 40]];
    const stops: int32[2][] = [[5], [15, 25]];
    return pairs.len() + stops[0].len();
}
```

## Read a function signature

| Position | Example | Meaning |
| --- | --- | --- |
| Function type | `(n: int32) => string` | A [callable value](../functions/arrows.md) |
| Read input | `prices: int32[]` | [Read](../ownership/ownership.md) for the call |
| Writable input | `prices: mut<int32[]>` | Exclusive permission to change the caller's list |
| Owned input | `prices: owned<int32[]>` | The function takes ownership |
| Read result | `borrow<int32, prices>` | [Read an element](../ownership/returns.md) backed by `prices` |
| Writable result | `mut<int32, prices>` | Change an element through the result |
| Stored borrow | `origins<View, prices>` | A value carrying a [dependency](../ownership/origins.md) on `prices` |
| No returned value | `void` | The call can finish without giving a value |
| No normal return | `never` | The call cannot reach the following statement |

Use [function results](../functions/functions.md) to distinguish returning nothing from returning a value that can be absent. A lookup can return `null` to its caller. A call of `missing` below cannot return to it.

```ts {file="lookup.ts" call='[price("tea"),price("bun")]' gives='[90,null]'}
function missing(): never { throw new Error("Missing menu"); }

export function price(item: string): int32 | null {
    if (item === "") { missing(); }
    return item === "tea" ? 90 : null;
}
```

## Read a parameter after extends

| Example | What a caller supplies |
| --- | --- |
| `T extends Priced` | A type that satisfies the [interface](../generics/bounds.md) |
| `T extends { price: int32 }` | A type with at least that [public field](../generics/fields.md) |
| `T extends Priced & Clone` | A type that satisfies both [requirements](../generics/capabilities.md) |
| `T extends int32 \| float64` | One of these [number types](../generics/numbers.md) |
| `T extends where<isFlat, T>` | [Check the description of T](../generics/where.md#inspect-a-type) for each concrete application |
| `K extends base<uint8>` | A `uint8` or a [named scalar over it](../generics/where.md#share-an-operation-across-base-types) |
| `N extends comptime<uint32>` | An integer in range, [evaluated at compile time](../generics/values.md) |
| `F extends typefn<2>` | A [type constructor](../generics/type-constructors.md) with two arguments |
| `F extends typefn<[Priced, _]>` | A constructor whose first argument can be any [priced type](../generics/constructor-bounds.md) |

Where a function needs the type parameter itself, it can return it. Where it needs only a field, the caller can keep the rest of the data.

```ts {file="cost.ts" call='bill()' gives='250'}
function cost<T extends { price: int32 }>(item: T, count: int32): int32 {
    return item.price * count;
}

export function bill(): int32 {
    return cost({ name: "tea", price: 125 }, 2);
}
```

## Find other types

For [text positions and matches](names.md#read-text-and-patterns), [tasks and shared state](names.md#run-work-and-share-data), [external values](../modules/unknown.md) and the [types used inside the compiler](names.md#read-types-and-expressions-during-compilation), see the list of names.
