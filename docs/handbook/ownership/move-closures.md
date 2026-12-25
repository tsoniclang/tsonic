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
    const size = move(() => names.count);
    return names.count;
}
```

```errors
return names.count;
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

Ask the new owner for the count. It can read the same list on each call.

```ts {file="read.ts" call='count()' gives='4'}
export function count(): uint32 {
    const names: string[] = ["Kai", "Jo"];
    const size = move(() => names.count);
    return size() + size();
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

## Leave every capture ready for reuse

The caller might invoke an arrow again. It cannot move a capture out and leave its place empty, even if this particular caller invokes it once.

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
export function post(): string {
    let items: string[] = ["A", "B"];
    let run = move((): uint32 => {
        const sent = replace(items, []);
        return sent.count;
    });
    return `${run()} then ${run()}`;
}
```

A value that [must be finished](../errors/finish.md) cannot become an owned capture. A closure has no operation that guarantees the caller will finish such a value. Moving an object that itself carries borrows preserves their sources.
