---
title: "Replacing and swapping"
description: "Use `replace` to install a new value and receive the previous one. The place stays initialized throughout the change."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/02-functions.md"]
---

## Take the old value

An ordinary assignment gives no result. The result of `replace` is the old value. The first argument needs writable access.

```ts {file="price.ts" call='prices()' gives='"80 to 95"'}
import { replace } from "common:ownership";

export function prices(): string {
    let price = 80;
    const old = replace(price, 95);
    return `${old} to ${price}`;
}
```

## Empty a list through a borrow

A function with a `mut` input can replace the whole list. Moving straight out of the borrowed variable would leave an empty place in the caller.

```ts {file="take.ts" refused="MOVE01"}
function drain(lines: mut<string[]>): string[] {
    return move(lines);
}
```

```errors
return move(lines);
            ^ MOVE01 The source does not grant ownership for this move.
```

Put an empty list in its place as part of the transfer. The result owns the old contents.

```ts {file="drain.ts" call='counts()' gives='"2 then 0"'}
import { replace } from "common:ownership";

function drain(lines: mut<string[]>): string[] {
    return replace(lines, []);
}

export function counts(): string {
    let lines: string[] = ["tea", "milk"];
    const sent = drain(lines);
    return `${sent.len()} then ${lines.len()}`;
}
```

## Read the old value in the new one

First the compiler resolves the place, including index checks. Then the replacement runs. It may read the destination while preparing the new value.

```ts {file="next.ts" call='daily()' gives='15'}
import { replace } from "common:ownership";

export function daily(): int32 {
    let stock = [4, 5];
    const old = replace(stock[1], stock[1] * 2);
    return old + stock[1];
}
```

A second change to the same destination conflicts. If computing the new value fails, the old value still occupies the place. The exchange itself neither releases a value nor fails.

## Preserve the declared type

Even after a test, the result type of `replace` is the type the place was declared to hold. Use the ordinary rules for missing values on that result.

```ts {file="nullable.ts" call='take()' gives='8'}
import { replace } from "common:ownership";

function remove(slot: mut<int32 | null>): int32 {
    if (slot === null) { return 0; }
    const old = replace(slot, null);
    return old ?? 0;
}

export function take(): int32 {
    let number: int32 | null = 8;
    return remove(number);
}
```

## Exchange two owners

A [destructuring assignment](../functions/destructuring.md#assign-several-places) evaluates the entire right side before writing. That lets two lists trade owners without copying their elements.

```ts {file="swap.ts" call='first()' gives='"tea"'}
export function first(): string {
    let front: string[] = ["milk"];
    let back: string[] = ["tea"];
    [front, back] = [move(back), move(front)];
    return front[0];
}
```

For two positions in one collection use [its exchange method](places.md#separate-array-positions).
