---
title: "Reading and writing an atomic value"
description: "Store one integer or boolean so that a reader always gets a complete value."
spec: ["lld/09-concurrency.md", "RESOURCES.md"]
---

## Set a flag

An `Atomic<T>` holds one value. Call `store` to change the value and `load` to read it. Each operation is a single step from the point of view of other threads.

```ts {file="stop.ts" call="stopped()" gives="true"}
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
export function winner(): int32 {
    const cell = new Atomic<int32>(0);
    const first = cell.compareExchange(0, 7);
    const second = cell.compareExchange(0, 9);
    return first + second;
}
```

The first call returns zero and installs seven. The second returns seven and leaves it in place. Another thread could change the cell immediately after either operation.

## Choose a supported type

Use a boolean or integer. A floating point value in an atomic cell is refused.

```ts {file="temperature.ts" refused="RESOURCE01"}
export function sensor(): void {
    const reading = new Atomic<float64>(18.5);
}
```

```errors
const reading = new Atomic<float64>(18.5);
                           ^ RESOURCE01 Check the resource type, payload and construction arguments.
```

For a reading rounded to tenths, store that whole number of tenths. If the application needs the floating point value itself, use a [mutex](locks.md).

```ts {file="temperature.ts" call="temperature()" gives="18.5"}
export function temperature(): float64 {
    const tenths = new Atomic<int32>(185);
    return float64(tenths.load()) / 10.0;
}
```

## Share a reading

For more than one owner, put the cell in [`Shared`](shared.md). A copy of the handle refers to the same cell. This example has a writer and a reader in one function.

```ts {file="progress.ts" call="latest()" gives="75"}
export function latest(): int32 {
    const writer = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const reader = writer.clone();
    writer.value.store(75);
    return reader.value.load();
}
```

Threads observe atomic operations in one order consistent with each thread's own steps. This does not turn a read followed by a write into a single operation.

## See how an increment gets lost

Two workers that both read 7 can both decide to write 8. The second write then loses one increment. Here the program arranges that order on one thread, so the outcome is repeatable.

```ts {file="increments.ts" call="lostUpdate()" gives="8"}
export function lostUpdate(): int32 {
    const count = new Atomic<int32>(7);
    const first = count.load();
    const second = count.load();
    count.store(first + 1);
    count.store(second + 1);
    return count.load();
}
```

A flag or a latest reading needs only one write. For changes that depend on a previous reading, put the whole calculation under [one lock](locks.md).
