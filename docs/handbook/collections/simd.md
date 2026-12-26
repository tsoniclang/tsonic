---
title: "Vectors on the CPU"
description: "Load a group of elements, operate on its lanes and store the result."
spec: ["lld/target-access/29-simd.md"]
---

## Load a vector

Install `@tsonic/simd` for CPU code. The number of lanes is part of the
type. A load copies the elements, so later changes to the source do not
change the vector.

```ts {file="dot.ts" call="invoice()" gives="26"}
import { Vector } from "@tsonic/simd";

export function invoice(): int32 {
    const prices: int32[] = [4, 6, 3, 2];
    const units: int32[] = [2, 1, 2, 3];
    const a = Vector.load<int32, 4>(prices, 0);
    const b = Vector.load<int32, 4>(units, 0);
    return a.dot(b);
}
```

The four products are 8, 6, 6 and 6. The dot product adds them in lane
order. Use `sum()` to add lanes without multiplying.

## Write a complete group

```ts {file="raise.ts" call="example()" gives="8"}
import { Vector } from "@tsonic/simd";

export function example(): int32 {
    let values: int32[] = [2, 3, 4, 5, 6];
    const block = Vector.load<int32, 4>(values, 1);
    const scale = new Vector<int32, 4>(2);
    const changed = block * scale;
    changed.store(values, 1);
    return values[2];
}
```

The offset counts elements from the start of the slice. Both operations
check the whole range first. A failed store changes no elements. When
the last group is short, finish with an ordinary loop.

For `Vector.loadAt` and `storeAt`, wrap the call in `unsafe(() => …)`.
First establish that the start is at most the count and that the lane
count fits in the remaining elements. These calls stay unchecked even
with `--test`.

## Select lanes

Use `a.less(b)` or `a.equal(b)` to obtain a mask. The expression
`a.choose(mask, b)` takes a lane from `a` where the mask is true and
from `b` elsewhere. A vector operation can use several instructions.
The floating-point operation `a.multiplyAdd(b, c)` can fuse its product
and sum, so the last bits can differ across machines.

The [GPU library](../gpu/layer.md) exports the same vector and mask
types from `gpu:core`. CPU vectors alone need no GPU device.
