---
title: "Reading and writing an atomic value"
description: "Store one integer or boolean so that a reader always gets a complete value."
spec: ["RESOURCES.md"]
---

## Set a flag

An `Atomic<T>` holds one value. Call `store` to change the value and `load` to read it. Each operation is a single step from the point of view of other threads.

```ts {file="stop.ts" call="stopped()" gives="true"}
import { Atomic } from "common:atomic";

function stop(requested: Atomic<boolean>): void {
    requested.store(true);
}

export function stopped(): boolean {
    const requested = new Atomic<boolean>(false);
    stop(requested);
    return requested.load();
}
```

The `const` keeps the same cell. Its methods can still change the value inside. There is no direct access to that storage. Use `load` for a read without a write. Use the same cell across [threads](threads.md).

## Claim a value once

Two threads can both read zero before either stores a value. Use `compareExchange(expected, desired)` to compare and conditionally write in one atomic step. It returns the value it found. If that value equals `expected`, the call stored `desired`. Both arguments run even when the comparison fails.

```ts {file="claim.ts" call="winner()" gives="7"}
import { Atomic } from "common:atomic";

export function winner(): int32 {
    const cell = new Atomic<int32>(0);
    const first = cell.compareExchange(0, 7);
    const second = cell.compareExchange(0, 9);
    return first + second;
}
```

The first call returns zero and installs seven. The second returns seven and leaves it in place. Another thread could change the cell immediately after either operation.

## Choose a supported type

Use `boolean` or an 8-, 16-, 32- or 64-bit signed or unsigned integer. Arithmetic operations such as `fetchAdd` need an integer.

For a reading rounded to tenths, store that whole number of tenths. If the application needs the floating point value itself, use a [mutex](locks.md).

```ts {file="temperature.ts" call="temperature()" gives="18.5"}
import { Atomic } from "common:atomic";

export function temperature(): float64 {
    const tenths = new Atomic<int32>(185);
    return float64(tenths.load()) / 10.0;
}
```

## Share a reading

For more than one owner, put the cell in [`Rc`](shared.md). A copy of the handle refers to the same cell. This example has a writer and a reader in one function.

```ts {file="progress.ts" call="latest()" gives="75"}
import { Rc } from "common:rc";
import { Atomic } from "common:atomic";

export function latest(): int32 {
    const writer = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const reader = writer.clone();
    writer.value.store(75);
    return reader.value.load();
}
```

With the default `SeqCst` order, threads observe those operations in one order consistent with each thread’s own steps. This does not turn a read followed by a write into a single operation.

## See how an increment gets lost

Two workers that both read 7 can both decide to write 8. The second write then loses one increment. Here the program arranges that order on one thread, so the outcome is repeatable.

```ts {file="increments.ts" call="lostUpdate()" gives="8"}
import { Atomic } from "common:atomic";

export function lostUpdate(): int32 {
    const count = new Atomic<int32>(7);
    const first = count.load();
    const second = count.load();
    count.store(first + 1);
    count.store(second + 1);
    return count.load();
}
```

## Count in one operation

`fetchAdd` adds the amount and returns the old value. `Relaxed` is enough
when the number alone matters. It gives no ordering for other data.

```ts {file="tickets.ts" call="next()" gives="8"}
import { Atomic, Relaxed } from "common:atomic";

export function next(): int32 {
    const count = new Atomic<int32>(7);
    return count.fetchAdd(1, Relaxed) + 1;
}
```

Use the default order if you have no reason to choose another. A store
with `Release` and a load with `Acquire` that observes that store can
publish earlier work. Import the order names from `common:atomic`.
For changes spanning several fields, put the calculation under
[one lock](locks.md).

## Choose an order

The order is the last argument. Another combination has no matching method,
so the compiler refuses it.

| Operation | Orders |
| --- | --- |
| `load` | `Relaxed`, `Acquire`, `SeqCst` |
| `store` | `Relaxed`, `Release`, `SeqCst` |
| `exchange`, `fetchAdd` | `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst` |
| `compareExchange` on success | `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst` |
| `compareExchange` on failure | `Relaxed`, `Acquire`, `SeqCst` |

`AcqRel` joins `Acquire` and `Release` for an operation that reads and
writes. A failed `compareExchange` only reads. If you leave out its second
order, it uses the reading part of the first one, for example `Acquire` for
`AcqRel`.

```ts {file="claim.ts" call="claim()" gives="[0, 1]"}
import { Atomic, AcqRel, Acquire } from "common:atomic";

export function claim(): int32[] {
    const owner = new Atomic<int32>(0);
    const found = owner.compareExchange(0, 1, AcqRel, Acquire);
    return [found, owner.load(Acquire)];
}
```

`fence(order)` gives an order to the operations around it without reading or
writing a value. It takes `Acquire`, `Release`, `AcqRel` or `SeqCst`.
