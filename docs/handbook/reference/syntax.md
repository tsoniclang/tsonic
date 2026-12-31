---
title: "Syntax"
description: "Find a source form by the place where you write it. The tables give short spellings and link to complete examples."
spec: ["LANGUAGE.md", "VALUES.md", "GENERICS.md", "OWNERSHIP.md", "RESOURCES.md"]
---

## Start a file

Each source file is a module. Its declarations can refer to one another. The compiler checks the bodies in the selected modules even if no call reaches them. A program begins at its [entry function](../modules/programs.md).

| Form | Example | Details |
| --- | --- | --- |
| Named import | `import { price as cost, type Item } from "./shop.ts"` | [Imports](../modules/imports.md) |
| Type import | `import type { Item } from "./shop.ts"` | [Use only the type](../modules/imports.md#import-only-a-type) |
| Module prefix | `import * as shop from "./shop.ts"` | Write `shop.price` or `shop.Item` |
| Type prefix | `import type * as rows from "./rows.ts"` | Only type names such as `rows.Row` |
| Direct export | `export const limit = 100` | [Constants](../compile-time/constants.md) |
| Named export | `export { cost as price, type Item }` | [Public names](../modules/reexports.md) |
| Re-export | `export { price } from "./shop.ts"` | Pass on a value |
| Type re-export | `export type { Item } from "./shop.ts"` | Pass on the type |
| All names | `export * from "./shop.ts"` | All exports of a source module |
| All types | `export type * from "./shop.ts"` | Only its exported types |
| Outside operation | `declare function read(): string` | [External function](../modules/external.md) with a contract |
| Outside class | `declare class Timer { stop(): void }` | [External class](../modules/external-classes.md) with a contract |

One import list can bring in a value and a type. The intermediate module gives the function a different local name. A second route uses a prefix to construct the class.

```ts {file="shop.ts" project="receipt"}
export class Item {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
}
export function price(item: Item): int32 { return item.cents; }
```

```ts {file="prices.ts" project="receipt"}
import { price as cost, type Item } from "./shop.ts";
export { cost as charge, type Item };
```

```ts {file="sales.ts" project="receipt"}
export type { Item } from "./prices.ts";
export { charge } from "./prices.ts";
```

```ts {file="bill.ts" project="receipt" call='total()' gives='125'}
import * as shop from "./shop.ts";
import { charge, type Item } from "./sales.ts";

export function total(): int32 {
    const tea: Item = new shop.Item(125);
    return charge(tea);
}
```

## Define a type

| Form | Example | Details |
| --- | --- | --- |
| Alias | `type Cents = int32` | [Type aliases](../types/aliases.md) |
| Type arguments | `Map<string, int32[]>` | [Types](types.md) can contain other types |
| Type default | `type Pair<A, B = A> = { left: A, right: B }` | [Defaults](../generics/inference.md) fill trailing arguments |
| Check | `N extends comptime<uint32> & where<fits, N>` | [Check a static input](../generics/where.md#check-a-size) |
| Named scalar | `type Month = uint8 & where<isMonth, _>` | [Check a value](../generics/where.md#name-a-checked-scalar) |
| Base bound | `K extends base<uint8 | uint16>` | [Read the base](../generics/where.md#share-an-operation-across-base-types) with `base(k)` |
| Static input | `N extends comptime<uint32>` | [Values as arguments](../generics/values.md) such as `Row<4>` |
| Type constructor | `F extends typefn<[Priced & Clone, _]>` | [Bounds by argument](../generics/constructor-bounds.md) |
| Open argument | `Entry<string, _>` | [One position left open](../generics/type-constructors.md#supply-an-alias) |
| Conditional alias | `type Item<X> = X extends Box<infer T> ? T : X` | [Choose a type](../generics/conditional-types.md) by a condition |
| Computed size | `int32[sum<A, B>]` | [A call without inputs](../compile-time/static.md#ask-for-a-size) in a type |
| Union | `type Id = \| int32 \| string` | [Alternatives](../types/unions.md), with an optional first bar |
| Array or list | `int32[3]`, `string[]` | [Fixed arrays](../collections/arrays.md) and [lists](../collections/lists.md) |
| Record | `{ size: int32, name: string }` | [Fields](../types/records.md) separated by commas or semicolons |
| Function | `(n: int32) => string` | [Function types](../functions/arrows.md) |
| Origin | `borrow<string, input>`, `origins<View, { item: input }>` | [Backing storage](../ownership/origins.md) |

Parentheses can group types. For example, `(int32 | string)[]` stores a choice in each element. A parameter such as `T extends int32 | float64` instead takes [one number type](../generics/numbers.md) at a time.

## Declare a function or a class

| Form | Example | Details |
| --- | --- | --- |
| Function | `function add(a: int32, b: int32): int32 { return a + b }` | [Results](../functions/functions.md) |
| Inferred result | `function twice(n: int32) { return n * 2 }` | Local helper with a result inferred from returns |
| Bound | `T extends Named & Priced` | [Require both interfaces](../generics/bounds.md) |
| Field bound | `T extends { cost: int32 }` | [Require a public field](../generics/fields.md) |
| Alternatives in a bound | `T extends Circle \| Square` | [One of them holds](../generics/conditions.md) |
| Static requirement | `interface Zero { zero(this: void): this; }` | [A method without an object](../generics/static-requirements.md) |
| Determined parameter | `interface Source<out T> { next(): T; }` | [The class fixes it](../generics/conditional-types.md#read-the-result-type-of-a-class) |
| Remaining arguments | `...items: Slice<string>` | [Last input](../functions/rest.md) |
| Input pattern | `function width({ size }: Box): int32 { return size }` | [Destructuring](../functions/destructuring.md) |
| Class | `class Box<T> implements Named, Priced` | [Classes](../types/classes.md) with explicit claims |
| Member | `private readonly id: uint32` | [Visibility and write access](../types/members.md) |
| Constructor | `constructor(n: uint32) { this.id = n }` | [Initialise each field](../types/constructors.md) |
| Method | `clear(this: mut<this>): void { this.items.clear() }` | [Receiver](../types/methods.md) before other inputs |
| Static function | `static cost(): int32 { return 12 }` | Called through the class name |
| Class constant | `static readonly size: uint32 = 12` | [One value for the class](../types/members.md) |
| Operator | `static [operators.add](a: Cost, b: Cost): Cost` | [Operator declarations](../types/operators.md) |
| Interface | `interface Reader<T> { read(): T }` | [Requirements](../types/generic-interfaces.md) |
| Decorators | `@reference`, `@drop`, `@finish` | [Class and method annotations](names.md#declare-a-permission-or-a-responsibility) |

For [overloads](../functions/overloads.md), write one body per declaration. A generic class can have several constructors. The class arguments are fixed before the compiler selects one.

## Choose the next statement

| Operation | Example | Details |
| --- | --- | --- |
| Bind | `const limit = 3`, `let count: int32` | [Declare and initialize](../basics/scope.md) |
| Bind several names | `const [first, , ...rest] = move(items)` | [Skip or collect positions](../functions/destructuring.md) |
| Read nested fields | `const { size: { width = 1 } } = row` | [Supply a default](../functions/destructuring.md#use-a-default) |
| Assign | `n += 1`, `n++`, `n ??= 0` | [Update a place](operators.md#update-a-place) |
| Assign several places | `[a, b] = [b, a]`, `({ name: row.name } = item)` | [Prepare all values first](../functions/destructuring.md#assign-several-places) |
| Test | `if (ready) { send(); } else { wait(); }` | [Conditions](../functions/conditions.md) |
| Repeat | `while (ready) { step(); }`, `do { step(); } while (ready);` | [Loops](../functions/loops.md) |
| Count | `for (let i = 0; i < 3; i++) { step(); }` | Omit the test for an unconditional loop |
| Visit | `for (const { key, value } of stock) { save(key, value); }` | [Iteration](../functions/for-of.md) |
| Jump | `break`, `continue`, `break rows`, `continue rows` | [Loop labels](../functions/labels.md) |
| Match a value | `case -1:`, `case limit:`, `default:` | [Switch cases](../functions/switch.md) |
| Match a type | `case is<Item>:`, `case has<{ price: int32 }>:`, `case null:` | [Type cases](../functions/switch.md#cover-all-the-types) |
| Leave a function | `return total`, `return` | [Return a result](../functions/functions.md) or leave without one |
| Signal failure | `throw new Error("Empty")`, `throw move(error)` | [Throw and catch](../errors/throwing.md) |
| Handle failure | `try { run() } catch (error) { log(error.message) }` | Omit the binding with `catch { }` |
| Act on exit | `try { run() } finally { close() }` | [Exit order](../errors/finally.md) |
| Hold a lock | `let guard = counter.lock()` | [Scoped permission](../concurrency/locks.md) |

Braces form a block with its own scope. A loop label goes on the loop. The label after a jump stays on the same line as `break` or `continue`.

## Build an expression

| Kind | Example | Details |
| --- | --- | --- |
| Number | `1_000`, `0xff`, `0b1`, `0o7`, `1.5`, `1e3` | [Number literals](../basics/numbers.md) |
| Text | `"tea"`, `'tea'` | [Strings and templates](../basics/strings.md) |
| Pattern | `/a+[b-z]/ims` | [Regular expressions](../basics/regular-expressions.md) |
| Truth or absence | `true`, `false`, `null` | [Missing values](../basics/absence.md) |
| Read or call | `this.items[i].price()`, `cost<int32>(n)` | [Evaluation order](../functions/assignment.md) |
| Construct | `new Box<int32>(1)`, `new uint8[4]()` | [Class instance](../types/classes.md) or [array](../collections/arrays.md) |
| Record | `{ name, size: 1 }`, `{ ...row, size: 2 }` | [Record spread](../types/spread.md) |
| Elements | `[first, ...more, ...move(last)]` | [List spread](../collections/spread.md) |
| Forward arguments | `longest(name, ...names)` | [One fixed input, then the entire rest input](../functions/rest.md) |
| Function | `() => 1`, `x => x`, `move(() => price)` | [Arrow functions](../functions/arrows.md) and [captures](../ownership/move-closures.md) |
| Test a type | `is<Box<_>>(item)`, `has<{ id: int32 }>(item)` | [Type patterns](../types/patterns.md) |
| Select | `a ? b : c`, `value ?? fallback` | [Operators and precedence](operators.md) |

## Suspend or produce items

| Declaration | Body or caller |
| --- | --- |
| `async function read(): Task<string>` | [Wait for a result](../concurrency/async.md) with `await read()` |
| `public async load(this: owned<this>): Task<void>` | [An async method](../concurrency/methods.md) can take ownership |
| `async () => await read()` | An async arrow also returns a task |
| `function* lines(): Sequence<string>` | [Produce an item](../concurrency/sequences.md) with `yield line` |
| `*items(this: owned<this>): Sequence<int32>` | A generator method takes ownership of its receiver |
| `async function* lines(): AsyncSequence<string>` | [Wait for items](../concurrency/async-sequences.md) with `for await (const line of lines())` |
| `yield* more()` | Relay the items of another sequence |

A generator starts work when a reader asks for an item. A task starts at the call. Write the expression after `throw`, `yield` or `yield*` on the same line as the keyword.

The generator below keeps the ticket numbers until the loop asks for them. The caller gives it the whole book with `move(book)`.

```ts {file="tickets.ts" call='total()' gives='33'}
import { Sequence } from "lang:sequences";

class Book {
    first: int32;
    constructor(first: int32) { this.first = first; }

    *items(this: owned<this>): Sequence<int32> {
        yield this.first;
        yield this.first + 1;
    }
}

export function total(): int32 {
    const book = new Book(16);
    let sum = 0;
    for (const ticket of move(book).items()) {
        sum += ticket;
    }
    return sum;
}
```

## End a line or a statement

A semicolon ends a statement. A line break can do so if the next token cannot continue it. A closing brace can end the preceding statement. A comment after `//` ends at the line break. A block comment starts with `/*` and ends at the next `*/`.

```ts {file="cost.ts" call='cost()' gives='90'}
export function cost(): int32 {
    const price = 75 // cents
    return price
        + 15
}
```

A return value must start on the line with `return`. A line break inside a comment counts. The line endings are LF, CR, CRLF, U+2028 and U+2029.

```ts {file="comment.ts" refused="SYN12"}
export function cost(): int32 {
    return /* cents
    including tax */ 90;
}
```

```errors
including tax */ 90;
                 ^ SYN12 Start the return value on the same line as return, or write return; for a bare return.
```

Put an opening parenthesis on the return line to continue a long calculation. For a bare return before an expression, write `return;` explicitly.

```ts {file="total.ts" call='cost()' gives='90'}
export function cost(): int32 {
    return (
        75 + 15
    );
}
```

After a line break, a name, literal or template can start a new expression. So can `this`, `new` and `await`. The opening marks `(`, `[` and `{` can also start one, as can the prefix operators `!`, `~`, `+` and `-`. See [comments, semicolons and names](../basics/names.md).

## Recognize a word by its position

A guard uses an ordinary `let` binding. The guard releases its lock when the block ends. See [Locks](../concurrency/locks.md).

The underscore is an ordinary name except in a [named scalar check](../generics/where.md#name-a-checked-scalar), a type pattern, an unrestricted slot of a [type constructor bound](../generics/constructor-bounds.md) and an [open type argument](../generics/type-constructors.md#supply-an-alias). For syntax outside the language, see [forms left out and what to write instead](../start/restrictions.md).
