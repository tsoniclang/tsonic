---
title: "One access without a bounds check"
description: "Use a range that you have established to read or write one element."
spec: ["lld/target-access/28-access.md", "lld/17-arrays.md"]
---

## Establish the range first

An ordinary [index](indexes.md) checks the bounds. Keep that check unless
you know why the index is in range at the moment of the access. A loop
counting from zero to the slice length needs no `unsafe`. The compiler
already removes that check.

Here a table gives the order in which to read three samples. The values
in the table are all below three. The test on the slice length makes
each of them valid even when the caller supplies more than three samples.

```ts {file="samples.ts" call="example()" gives="645"}
import { unsafe } from "lang:unsafe";

function sample(values: Slice<int32>): int32 {
    if (values.len() < 3) {
        throw new Error("Expected three samples");
    }
    const order: uint32[] = [2, 0, 1];
    let result: int32 = 0;
    for (const i of order) {
        result = result * 10 + unsafe(() => values[i]);
    }
    return result;
}

export function example(): int32 {
    const values: int32[] = [4, 5, 6];
    return sample(values);
}
```

The arrow identifies one access. It creates no function value. You assume
that the index is less than the current count. Violating that condition
has no defined result in an ordinary build. Build with `--test` to keep
the check on these accesses.

## Write one element

A write needs exclusive access. Here the test also handles an empty slice.

```ts {file="set.ts" call="example()" gives="42"}
import { unsafe } from "lang:unsafe";

function update(values: mut<Slice<int32>>): void {
    if (values.len() > 0) {
        unsafe(() => values[0] = 42);
    }
}

export function example(): int32 {
    let values: int32[] = [0];
    update(values);
    return values[0];
}
```

In `unsafe(() => rows[j][i] = other[k])` the checks at `j` and `k`
remain. The receiver and its indexes are evaluated before the right side.
A compound write such as `unsafe(() => totals[i] += n)` selects its
element once. Replacing a value still releases it as usual.

The same rule covers fixed arrays and device slices. It cannot prove
membership of a map, waive a loan rule or remove a barrier.
