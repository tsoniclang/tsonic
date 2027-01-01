---
title: "Language and library names"
description: "Find the module that supplies a name and see how to use it."
spec: ["LANGUAGE.md", "OWNERSHIP.md", "GENERICS.md", "RESOURCES.md"]
---

## Find the declaration a name selects

Local declarations come first, then declarations and imports of the file, then the [automatic imports](../modules/package-settings.md) of the package.
The following tables assume the [settings for the common library](../start/install.md#turn-on-the-common-library).
A name outside those settings needs an import.

| Module | Names |
| --- | --- |
| `lang:defaults` | Numbers except `bfloat16`, ownership operations and types, `char`, `is`, `Task`, `Error` and `Slice` |
| `lang:basics` and `lang:collections` | `char`, `is`, `Task` and `Error`, and `Slice`. Both are part of `lang:defaults` |
| `common:prelude` | Text, patterns, maps, sets, hashing, `Index` and the three types that `ast` needs |
| `lang:capabilities` | `Clone`, `Copy`, `Send`, `Sync`, `Plain`, `ThreadBound`, `MustNotSuspend`, `NonNull`, `Add`, `Subtract`, `Multiply`, `Divide` and `Remainder` |
| `lang:classes` | `reference`, `drop` and `finish` |
| `lang:sequences` | `Sequence` and `AsyncSequence` |
| `lang:arithmetic` | `operators`, `wrappingAdd`, `wrappingSubtract`, `wrappingMultiply`, `wrappingNegate`, `wrappingPower` |
| `lang:comptime` | `typefn`, `condition`, `comptime`, `code`, `has`, `where` and `base` |
| `lang:ast` and `common:ast` | Import `ast` and `typeid` from the former and the description types from the latter |
| `lang:attributes` | [`attr`, `inline`, `align`, `packed`, `cname`, `deprecated` and `native`](../compile-time/attributes.md) |
| `lang:storage`, `lang:cell` and `lang:atomic` | Operations on [blocks, cells and words](../collections/blocks.md) for a collection of your own |
| `lang:unsafe` | `unsafe` and `Unsafe` |

Use `import { bfloat16 } from "lang:numbers"` for that number type.
A function that you call `checked` behaves like the function you wrote.

```ts {file="stamp.ts" call='receipt()' gives='"Checked order 21"'}
function move(order: int32): string { return `Checked order ${order}`; }

export function receipt(): string { return move(21); }
```

To give a language name a second spelling, [export it under that name](../modules/reexports.md) and import it. The new name still selects the original operation. These files go side by side.

```ts {file="units.ts" project="units"}
export { uint16 as Count };
```

```ts {file="basket.ts" project="units" call='total()' gives='42'}
import { Count } from "./units.ts";

export function total(): Count {
    const packs: uint8 = 6;
    return Count(packs) * 7;
}
```

The words `boolean`, `string`, `null`, `void` and `never` are part of the [type syntax](types.md). Brackets for arrays and lists also have their meaning directly from the syntax.

## Choose a number or operation

| Names | Example | Meaning |
| --- | --- | --- |
| `int8`, `int16`, `int32`, `int64`, `int128` | `int64(count)` | [Signed number types](../basics/numbers.md) and their conversions |
| `uint8`, `uint16`, `uint32`, `uint64`, `uint128` | `uint32(code)` | [Unsigned number types](../basics/numbers.md) and their conversions |
| `float16`, `bfloat16`, `float32`, `float64` | `float64(total)` | [Floating types and conversions](../basics/conversions.md) |
| `add` from `common:wrapping` | `add(count, 1)` | [Keep the low bits](../basics/arithmetic.md#recognise-overflow) |
| `Wrapping` from `common:wrapping` | `new Wrapping<uint32>(0)` | [An integer whose operators wrap](../basics/arithmetic.md#use-wrapping-values-with-operators) |
| `add` from `common:checked` | `add(count, 1)` | [Report overflow](operators.md#check-integer-overflow) |
| `operators` | `static [operators.add]` | [Define a binary operation](../types/operators.md) on a class |
| `add`, `subtract`, `multiply`, `divide`, `remainder` | `operators.remainder` | Members of `operators` for `+`, `-`, `*`, `/` and `%` respectively |
| `index`, `indexMut`, `deref`, `derefMut` | `[operators.deref]` | Members of `operators` for [brackets](../collections/indexed.md) and [`.value`](../types/operators.md#give-access-to-the-content-with-value) |
| `clone`, `iterate`, `next` | `[operators.next]` | Members of `operators` for [a copy](../ownership/copying.md) and [a loop](../collections/cursors.md) |

A numeric name in a type position selects the type. In a call it converts one number. The separate function `parseInt32(text)` returns `null` on a failed conversion.

```ts {file="packs.ts" call='[packs("23"),packs("none")]' gives='[46,null]'}
import { multiply } from "common:checked";

export function packs(text: string): int32 | null {
    const pairs = parseInt32(text);
    if (pairs === null) { return null; }
    return multiply(pairs, 2);
}
```

## Pass and keep values

| Name | Example | Meaning |
| --- | --- | --- |
| `mut` | `count: mut<int32>` | [Change a place](../ownership/ownership.md) |
| `owned` | `jobs: owned<string[]>` | [Take ownership](../ownership/ownership.md) |
| `borrow` | `borrow<string, jobs>` | [Return read access](../ownership/returns.md) |
| `origins` | `origins<View, jobs>` | [Name a source](../ownership/origins.md) of stored borrows |
| `move` | `move(jobs)` | [Transfer an owner](../ownership/values.md) |
| `clone` | `point.clone()` | Request a [copy](../ownership/copying.md) |
| `replace` from `common:ownership` | `replace(jobs, [])` | [Exchange a value](../ownership/replace.md) and receive the old one |
| `is` | `is<int32>(id)` | [Test a type](../types/patterns.md) |
| `has` | `has<{ id: int32 }>(row)` | [Test for public fields](../types/patterns.md) or [another condition](../generics/conditions.md) |

## Declare a permission or a responsibility

| Name | Where it goes | Meaning |
| --- | --- | --- |
| `Plain` | `T extends Plain` | Store elements of this type in [device memory](../gpu/values.md) |
| `Clone` | `class Point implements Clone` | Allow `clone` when the [fields permit it](../ownership/copying.md) |
| `Copy` | `T extends Copy` | Allow a copy [without an explicit request](../generics/capabilities.md) |
| `once` | `once<() => int32>` | [Consuming a function](../ownership/move-closures.md) |
| `ThreadBound` | `class Window implements ThreadBound {}` | [Thread affinity](../concurrency/threads.md) |
| `Send` | `T extends Send` | [Transfer to another thread](../concurrency/threads.md) |
| `Sync` | `T extends Sync` | Allow [concurrent read access](../concurrency/threads.md) |
| `@reference` | Before a class | Give each instance [identity](../ownership/reference.md) |
| `@drop` | Before one method | Run [automatic cleanup](../errors/cleanup.md) |
| `@finish` | Before each permitted endpoint | Require [explicit completion](../errors/finish.md) |

Write a decorator as a bare name after `@`. An alias of the same declaration still counts as the same decorator. Writing it twice on one declaration is an error.

```ts {file="duplicate.ts" refused="BIND01"}
import { reference } from "lang:classes";

@reference
@reference
class Door {}
```

```errors
@reference
^ BIND01 This name is already declared in the same scope, or one assignment writes this place twice.
```

One annotation gives the class identity. Two constructions produce different objects.

```ts {file="doors.ts" call='same()' gives='false'}
import { reference } from "lang:classes";

@reference
class Door {}

export function same(): boolean {
    const entrance = new Door();
    const exit = new Door();
    return entrance === exit;
}
```

## Read text and patterns

| Name | Example | Meaning |
| --- | --- | --- |
| `Position` | `text.start()` | A [character boundary](../basics/characters.md) |
| `RegExp` | `/AB[0-9]+/` | A [pattern](../basics/regular-expressions.md) |
| `Match` | `pattern.find(text)` | A [match](../basics/regular-expressions.md#take-the-first-match) when the search succeeds |

```ts {file="ticket.ts" call='ticket("Paid AB47 today")' gives='"AB47"'}
export function ticket(line: string): string {
    const ticket: RegExp = /AB[0-9]+/;
    const found: Match | null = ticket.find(line);
    if (found === null) { return ""; }
    const from: Position = found.start();
    return line.slice(from, found.end());
}
```

## Store and visit several values

| Name | Example | Use |
| --- | --- | --- |
| `Index` | `Index.from<4>(position)` | [Check a position](../collections/indexes.md) against a fixed size |
| `Slice` | `Slice<uint8>` | [Read part](../collections/slices.md) of an array or list |
| `operators.iterate` | `[operators.iterate](this: Palette)` | [Return a cursor](../collections/indexed.md) |
| `Map` | `new Map<string, int32>()` | [Find a value by key](../collections/maps.md) |
| `Set` | `new Set<string>()` | [Keep distinct keys](../collections/sets.md) |

## Run work and share data

| Name | Example | Meaning |
| --- | --- | --- |
| `Task` | Write `Task<T>` for a task producing T. | [Work with one result](../concurrency/async.md) |
| `Sequence` | `Sequence<string>` | [Items produced on request](../concurrency/sequences.md) |
| `AsyncSequence` | `AsyncSequence<string>` | [Items that can take time](../concurrency/async-sequences.md) |
| `Rc` from `common:rc` | `new Rc<string>("open")` | [Share ownership](../concurrency/shared.md) on one thread |
| `Arc` from `common:arc` | `new Arc<string>("open")` | Share a value across threads when its type supports `Send` and `Sync` |
| `Weak` from the owner’s module | `owner.downgrade()` | [Look up a value](../concurrency/weak.md) without keeping it alive |
| `Atomic` from `common:atomic` | `new Atomic<boolean>(false)` | [Read or write one cell](../concurrency/atomic.md) in a single step |
| `Mutex` from `common:mutex` | `new Mutex<int32>(0)` | [Hold a lock](../concurrency/locks.md) during a sequence of operations |
| `Condvar` from `common:mutex` | `changed.wait(guard)` | [Wait for a change](../concurrency/locks.md#wait-for-a-change) under a mutex |
| `Error` | `new Error("No stock")` | [Report a failure](../errors/throwing.md) |
| `Unknown` from `common:interop` | `Unknown.from("tea")` | A [library value](../modules/unknown.md) of unspecified type |
| `unsafe` | `unsafe(() => read(n))` | Accept responsibility for a [condition on an external call](../modules/unsafe.md) |

## Read types and expressions during compilation

| Name | What to look for |
| --- | --- |
| `typefn` | A [type constructor bound](../generics/type-constructors.md) such as `typefn<1>` |
| `condition` | A parameter that [stands for a condition](../generics/conditions.md#take-a-condition-as-an-argument) |
| `where` | [Check explicit inputs](../generics/where.md) using a function |
| `base` | [Constrain or read a scalar base](../generics/where.md#share-an-operation-across-base-types) |
| `comptime` | [Evaluate an expression](../compile-time/comptime.md) or require a [static argument](../generics/values.md) |
| `ast` | [Describe a type](../compile-time/ast.md) with `ast<T>()` or receive an expression through `ast<F>` |
| `code` | [Generate a function](../compile-time/code.md) from one arrow in text |
| `TypeAst`, `TypeReference` | A [description](../compile-time/ast.md) and a reference for requesting another one |
| `BasicType` | The name of a basic type such as `uint8` |
| `ArrayType`, `ListType` | [Element types](../compile-time/ast.md#read-one-level-at-a-time) |
| `UnionType` | [Members and absence](../compile-time/ast.md#separate-absence-from-other-alternatives) |
| `ClassType`, `RecordType`, `FieldAst` | A [class or record and its public fields](../compile-time/fields.md) |
| `ConstructorAst`, `InputAst` | A [constructor](../compile-time/fields.md#check-how-to-construct-a-class) and its inputs |
| `FunctionAst`, `ExpressionAst` | An [arrow](../compile-time/expressions.md) and the expression it returns |
| `InputRead`, `FieldRead` | The position of an input or the object and name of a field |
| `WrittenValue`, `OperationAst` | A [literal or operation](../compile-time/expressions.md#inspect-a-written-value) |
