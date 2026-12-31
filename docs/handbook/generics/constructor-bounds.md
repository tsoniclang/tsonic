---
title: "Bounds for type constructors"
description: "A type constructor may accept only certain arguments. List the requirements inside `typefn` so the caller and the body agree on every permitted application."
spec: ["GENERICS.md", "LANGUAGE.md"]
---

## State what the argument must provide

A queue of ranked jobs needs a type with a `rank` method. A bound with a bracketed entry can ask for just those types.

```ts {file="rank.ts" call='rank()' gives='4'}
import { typefn } from "lang:comptime";

interface Ranked { rank(): int32; }
class Job implements Ranked {
    rank(): int32 { return 4; }
}

class Queue<T extends Ranked> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

type Jobs<F extends typefn<[Ranked]>> = F<Job>;

export function rank(): int32 {
    const jobs: Jobs<Queue> = new Queue<Job>(new Job());
    return jobs.item.rank();
}
```

The bound promises that `F` accepts every ranked type. It promises no methods on the finished type `F<Job>`. The example knows the field `item` because it has chosen `Queue`.

## Match the full promise

A constructor that requires a rank cannot accept arbitrary types. Here `typefn<1>` allows the body to supply any type, even one without a rank.

```ts {file="unrestricted.ts" refused="KIND02"}
import { typefn } from "lang:comptime";

interface Ranked { rank(): int32; }
class Queue<T extends Ranked> {}
type Store<F extends typefn<1>> = F<int32>;
type Numbers = Store<Queue>;
```

```errors
type Numbers = Store<Queue>;
                     ^ KIND02 The type constructor does not match the required kind or arity. It does not take every type that can be given to it here. Its bound asks for more.
```

Use a bracketed requirement as above, or choose a constructor that accepts every type.

## Name an entry

An entry can have a label. A later entry or the condition on the result can then refer to it. The label has no meaning outside of the list.

```ts {file="label.ts" call='rank()' gives='1'}
import { typefn } from "lang:comptime";

interface Ranked { rank(): int32; }
class Job implements Ranked { rank(): int32 { return 1; } }
type Board<F extends typefn<[T: Ranked]>> = F<Job>;
type Slot<T> = { next: T };

export function rank(): int32 {
    const jobs: Board<Slot> = { next: new Job() };
    return jobs.next.rank();
}
```

Entries cannot be optional or collect remaining arguments. A constructor accepting every type also accepts each ranked type.

```ts {file="plain.ts" call='rank()' gives='1'}
import { typefn } from "lang:comptime";

interface Ranked { rank(): int32; }
class Job implements Ranked { rank(): int32 { return 1; } }
type Board<F extends typefn<[Ranked]>> = F<Job>;
type Open<F extends typefn<1>> = Board<F>;
type Slot<T> = { next: T };

export function rank(): int32 {
    const jobs: Open<Slot> = { next: new Job() };
    return jobs.next.rank();
}
```

## Leave one position open

Write `_` for an argument with no requirement. An entry can also require several permissions joined by `&`. Here only the first position needs a public field.

```ts {file="two.ts" call='caption()' gives='"A"'}
import { typefn } from "lang:comptime";

type Entry<A, B> = { key: A, value: B };
type Stock<F extends typefn<[{ id: string }, _]>> =
    F<{ id: string }, int32>;

export function caption(): string {
    const row: Stock<Entry> = { key: { id: "A" }, value: 8 };
    return row.key.id;
}
```

At least one entry must have a bound or a label. For two unrestricted arguments write `typefn<2>`.

## Take a size or another constructor

An entry can ask for a static value. Here `F` needs a length, and `Four` supplies it.

```ts {file="size.ts" call='length()' gives='4'}
import { comptime, typefn } from "lang:comptime";

class Buffer<N extends comptime<uint32>> {
    length(): uint32 { return N; }
}

type Four<F extends typefn<[N: comptime<uint32>]>> = F<4>;

export function length(): uint32 {
    const cells: Four<Buffer> = new Buffer<4>();
    return cells.length();
}
```

An entry can also ask for a type constructor.

```ts {file="constructor.ts" call='item()' gives='7'}
import { typefn } from "lang:comptime";

type Box<T> = { item: T };
type Apply<M extends typefn<1>, T> = M<T>;
type Make<H extends typefn<[M: typefn<1>, T: _]>> = H<Box, int32>;

export function item(): int32 {
    const made: Make<Apply> = { item: 7 };
    return made.item;
}
```

## Promise something about the result

The second argument of `typefn` is a condition on every type that `F` can make. The body may rely on it.

```ts {file="result.ts" call='twice()' gives='"4 4"'}
import { Clone } from "lang:capabilities";
import { typefn } from "lang:comptime";

type Same<T extends Clone> = T;

function pair<F extends typefn<[T: Clone], Clone>>(
    item: F<int32>
): origins<F<int32>[], never> {
    const second = item.clone();
    return [second.clone(), move(second)];
}

export function twice(): string {
    const items = pair<Same>(4);
    return `${items[0]} ${items[1]}`;
}
```

The compiler checks the promise for every argument that the list allows, not only for the ones this program uses. Without the bound on its argument, `Same` could not promise a result that can be cloned.

```ts {file="promise.ts" refused="KIND02"}
import { Clone } from "lang:capabilities";
import { typefn } from "lang:comptime";

type Open<T> = T;
type Copies<F extends typefn<1, Clone>, T> = F<T>;
type Row = Copies<Open, int32>;
```

## Accept a wider set of numbers

An implementation may accept more types than its callers need. Every member of the required set has to be accepted, regardless of how many other types the implementation supports.

```ts {file="wide.ts" call='read()' gives='8'}
import { typefn } from "lang:comptime";

class Sample<T extends int32 | float64 | uint32> {
    value: T;
    constructor(value: T) { this.value = value; }
}

type Reading<F extends typefn<[int32 | float64]>> = F<int32>;

export function read(): int32 {
    const item: Reading<Sample> = new Sample<int32>(8);
    return item.value;
}
```

A constructor that omits `float64` cannot keep the same promise, even if the particular alias only uses `int32`.

```ts {file="narrow.ts" refused="KIND02"}
import { typefn } from "lang:comptime";

class Sample<T extends int32 | uint32> {}
type Reading<F extends typefn<[int32 | float64]>> = F<int32>;
type Result = Reading<Sample>;
```

```errors
type Result = Reading<Sample>;
                      ^ KIND02 The type constructor does not match the required kind or arity. It does not take every type that can be given to it here. Its bound asks for more.
```

## Check the application inside the definition

Every use in the body must supply an argument allowed by its entry. The compiler checks that rule even before any caller chooses `F`.

```ts {file="wrong.ts" refused="BOUND01"}
import { typefn } from "lang:comptime";

interface Ranked { rank(): int32; }
type Invalid<F extends typefn<[Ranked]>> = F<string>;
```

```errors
type Invalid<F extends typefn<[Ranked]>> = F<string>;
                                             ^ BOUND01 The supplied type does not meet its declared bound.
```

Use a type that implements `Ranked`, such as `Job` in the first example. A method implementing an interface must accept every constructor its requirement allows.
