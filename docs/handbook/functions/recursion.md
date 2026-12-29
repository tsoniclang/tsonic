---
title: "Recursion and mutual recursion"
description: "A function can call itself directly or through other functions. Give the calls a stopping condition and enough type information to check the result."
spec: ["lld/20-records-and-patterns.md", "lld/05-generics.md", "LANGUAGE.md"]
---

## Reduce the remaining work

A packing machine makes stacks of six. The last stack may be shorter. Each call works on six fewer items until none remain.

```ts {file="stack.ts" call='stacks(14)' gives='3'}
export function stacks(items: int32): int32 {
    if (items <= 0) { return 0; }
    return 1 + stacks(items - 6);
}
```

Each active call has its own parameters and local variables. Use a [loop](loops.md) for a long linear calculation when you do not need to keep earlier calls active.

## Give the recursive call a result type

Even when the first return is a number, the compiler needs the type of the other return too. Without an annotation that requires the result it is trying to compute.

```ts {file="cycle.ts" refused="RESULT01"}
function packs(items: int32) {
    if (items <= 0) { return 0; }
    return 1 + packs(items - 6);
}
```

```errors
function packs(items: int32) {
         ^ RESULT01 "packs" The result of this function has to be written. The reason says why. The result depends on itself. One function in the circle has to write its result.
```

Write `function packs(items: int32): int32` as in the first example. In a group of mutually dependent results one annotation can break the cycle.

## Call each other

In this schedule the first three days are work days. Two days off follow. The result of `off` follows from the written result of `work` and the text it returns itself.

```ts {file="schedule.ts" call='[work(1),work(4),work(6)]' gives='["work","off","work"]'}
export function work(day: int32): string {
    if (day <= 3) { return "work"; }
    return off(day - 3);
}

function off(day: int32) {
    if (day <= 2) { return "off"; }
    return work(day - 2);
}
```

The order of the declarations does not matter. The same need for a written type arises when an inferred constant leads back to the function.

## Walk nested values

A class can contain a list of children. Each child gives the recursive function a smaller tree. The input stays with the caller.

```ts {file="folder.ts" call='files()' gives='6'}
class Folder {
    local: int32;
    children: Folder[];
    constructor(count: int32) {
        this.local = count;
        this.children = [];
    }
}

function count(folder: Folder): int32 {
    let total = folder.local;
    for (const child of folder.children) {
        total += count(child);
    }
    return total;
}

export function files(): int32 {
    let root = new Folder(1);
    root.children.push(new Folder(5));
    return count(root);
}
```

## Stop without a result

A helper without any return expression has type `void`. The compiler can establish that before checking the recursive call.

```ts {file="countdown.ts" call='remaining()' gives='0'}
function drain(items: mut<int32>) {
    if (items <= 0) { return; }
    items--;
    drain(items);
}

export function remaining(): int32 {
    let packets = 4;
    drain(packets);
    return packets;
}
```

Recursive [generic calls](../generics/functions.md) also need a finite set of types. Reducing a run-time counter alone cannot bound a chain that builds a larger type at every call.
