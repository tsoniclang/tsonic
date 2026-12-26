---
title: "One access without a bounds check"
description: "Use a range that you have established to read or write one element."
spec: ["lld/28-access.md", "lld/17-arrays.md"]
---

## Establish the range first

An ordinary [index](indexes.md) checks the bounds. Keep that check unless
you know why the index is in range at the moment of the access. The
following loop counts elements from zero to one less than the slice
length. Nothing changes the slice during the loop.

```ts {file="sum.ts" call="total([4, 5, 6])" gives="15"}
export function total(values: Slice<int32>): int32 {
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < values.count; i += 1) {
        sum += unsafe(() => values[i]);
    }
    return sum;
}
```

The arrow identifies one access. It creates no function value. You assume
that the index is less than the current count. Violating that condition
has no defined result in an ordinary build. Build with `--test` to keep
the check on these accesses.

## Write one element

A write needs exclusive access. Here the test also handles an empty slice.

```ts {file="set.ts" call="example()" gives="42"}
function update(values: mut<Slice<int32>>): void {
    if (values.count > 0) {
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
