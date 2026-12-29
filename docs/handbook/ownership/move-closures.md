---
title: "Arrows that own their captures"
description: "Wrap an arrow in `move` to give it its own values. Inputs that allow implicit copying are copied at creation. Other captures transfer ownership."
spec: ["lld/06-closures.md", "OWNERSHIP.md"]
---

## Keep the value at creation

A plain arrow borrows. A moving arrow can keep a number while the original variable changes.

```ts {file="price.ts" call='prices()' gives='"80 and 95"'}
export function prices(): string {
    let price = 80;
    const old = move(() => price);
    price = 95;
    return `${old()} and ${price}`;
}
```

This is different from `move(price)` on its own. Moving the number directly consumes the old place. Creating the arrow copies it.

## Transfer a list

A list cannot supply a copy. The moving arrow takes ownership at creation, even if no call has run yet.

```ts {file="list.ts" refused="LOCAL01"}
export function count(): uint32 {
    const names: string[] = ["Kai", "Jo"];
    const size = move(() => names.len());
    return names.len();
}
```

```errors
return names.len();
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

Ask the new owner for the count. It can read the same list on each call.

```ts {file="read.ts" call='count()' gives='4'}
export function count(): uint32 {
    const names: string[] = ["Kai", "Jo"];
    const size = move(() => names.len());
    return size() + size();
}
```

## Take just one field

A moving arrow takes what it uses in the order the places first appear in the source. Reading one field twice makes one capture. A call on the whole object would take the object.

```ts {file="part.ts" call='print()' gives='"A 3"'}
type Batch = { tickets: int32[], label: string };

export function print(): string {
    let batch: Batch = { tickets: [4, 5, 6], label: "A" };
    const size = move(() => batch.tickets.len());
    batch.tickets = [];
    return batch.label + " " + `${size()}`;
}
```

The new list fills the space left by the transfer. See [moving one field](partial.md).

## Decide which counter should change

A moving arrow would copy the number behind the writable input. A change to that copy could never reach the caller. The compiler rejects the write.

```ts {file="detached.ts" refused="ARROW02"}
function increment(count: mut<int32>): void {
    let step = move(() => { count++; });
    step();
}
```

```errors
let step = move(() => { count++; });
                        ^ ARROW02 The captured value cannot be used with this closure lifetime or access.
```

Use a borrowing arrow to change the original.

```ts {file="attached.ts" call='tickets()' gives='2'}
function increment(count: mut<int32>): void {
    let step = () => { count++; };
    step();
}

export function tickets(): int32 {
    let count = 1;
    increment(count);
    return count;
}
```

## Keep the state for another call

A moving arrow can change a value it owns. The function itself then needs a writable local. Here each call advances the private counter.

```ts {file="tickets.ts" call='tickets()' gives='"41 42"'}
export function tickets(): string {
    let start = 40;
    let next = move((): int32 => {
        start++;
        return start;
    });
    return `${next()} ${next()}`;
}
```

## Give one call to another function

Use `once` from `lang:ownership` when the receiver may call a function
at most once. This arrow takes the list when you pass it to `run`.
It can then hand the whole list to `send`.

```ts {file="once.ts" call="postOnce()" gives="2"}
function send(items: owned<string[]>): uint32 { return items.len(); }
function run(job: owned<once<() => uint32>>): uint32 { return job(); }

export function postOnce(): uint32 {
    let items: string[] = ["A", "B"];
    return run(() => send(move(items)));
}
```

Calling `job` a second time is a use after move. If `run` returns without
calling it, the list is released with the function.

## Leave every capture ready for reuse

The caller might invoke a repeatable arrow again. It cannot move a capture out and leave its place empty, even if this particular caller invokes it once.

```ts {file="empty.ts" refused="ARROW02"}
function send(items: owned<string[]>): void {}

export function post(): void {
    let items: string[] = ["letter"];
    let run = move((): void => { send(move(items)); });
    run();
}
```

```errors
let run = move((): void => { send(move(items)); });
                                                ^ ARROW02 The captured value cannot be used with this closure lifetime or access.
```

Use `replace` to leave the capture initialized on every exit, including failure.

```ts {file="again.ts" call='post()' gives='"2 then 0"'}
import { replace } from "common:ownership";

export function post(): string {
    let items: string[] = ["A", "B"];
    let run = move((): uint32 => {
        const sent = replace(items, []);
        return sent.len();
    });
    return `${run()} then ${run()}`;
}
```

## Restore the contents even when work fails

A reporting function borrows the items for each print run. The arrow takes the items field and temporarily exchanges its contents for an empty list. The caller fills the original field with a new list. A `finally` block puts them back before the next call, even when the printer fails.

```ts {file="retry.ts" call='retry()' gives='2'}
import { replace } from "common:ownership";

type Tray = { items: string[] };

function print(items: string[], online: boolean): uint32 {
    if (!online) { throw new Error("Offline"); }
    return items.len();
}

export function retry(): uint32 {
    let tray: Tray = { items: ["bill", "receipt"] };
    let run = move((online: boolean): uint32 => {
        const batch = replace(tray.items, []);
        try {
            return print(batch, online);
        } finally {
            tray.items = move(batch);
        }
    });
    tray.items = [];
    try {
        return run(false);
    } catch {
        return run(true);
    }
}
```

A value that [must be finished](../errors/finish.md) cannot become an owned capture. A closure has no operation that guarantees the caller will finish such a value. Moving an object that itself carries borrows preserves their sources.
