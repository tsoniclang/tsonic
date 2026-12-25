---
title: "Split a slice"
description: "Use split to borrow two separate parts of a collection in one operation. The compiler knows that changing an element in one part leaves the other part alone."
spec: ["lld/17-arrays.md", "OWNERSHIP.md"]
---

## Separate a header from the data

Write the names for the two [slices](slices.md) inside square brackets. The position passed to `split` is the count of the first part and the original index of the first item in the second part.

```ts {file="table.ts" call="show()" gives='"Name above Tea, Coffee"'}
export function show(): string {
    const rows = ["Name", "Tea", "Coffee"];
    const [header, drinks] = rows.split(1);
    return header[0] + " above " + drinks.join(", ");
}
```

The source can be an array, a list or a slice. The program evaluates the source and position once. A position of zero leaves the first half empty. A position equal to the count leaves the second half empty. A larger position fails before either part is available. The compiler reports a known invalid position on a fixed array as INDEX01.

```ts {file="pages.ts" call="[sizes(0), sizes(3)]" gives='["0 and 3", "3 and 0"]'}
export function sizes(at: uint32): string {
    const pages = [1, 2, 3];
    const [first, last] = pages.split(at);
    return `${first.count} and ${last.count}`;
}
```

## Use only one side

Omit the first name to take the end. Write one name to keep the beginning. The unused side ends immediately.

```ts {file="page.ts" call="title()" gives='"Report by Ana"'}
export function title(): string {
    const words = ["Report", "by", "Ana"];
    const [heading] = words.split(1);
    const [, credit] = words.split(1);
    return heading[0] + " " + credit.join(" ");
}
```

Unlike a [string split](../basics/string-operations.md), this operation cannot give you a value for the pair. It belongs directly in a declaration inside a function. Use one or two simple names. Neither a default value, a nested pattern nor a rest of the elements belongs here.

```ts {file="page.ts" refused="PATTERN04"}
export function size(): uint32 {
    const words = ["Report", "by", "Ana"];
    const parts = words.split(1);
    return parts.count;
}
```

```errors
const parts = words.split(1);
              ^ PATTERN04 `split` makes two parts that need names at once: `const [head, tail] = list.split(at);`. One name can be left out.
```

## Change both parts

By default each name gives access for reading. For changes, write `mut<Slice<int32>>` after the two names. This one type describes each half separately. The [borrow](../ownership/ownership.md) lasts until the last use of each part.

```ts {file="meters.ts" call="swapEnds()" gives='"9 and 2"'}
function swap(first: mut<int32>, last: mut<int32>): void {
    const old = first;
    first = last;
    last = old;
}

export function swapEnds(): string {
    let values = [2, 5, 9];
    let [left, right]: mut<Slice<int32>> = values.split(1);
    swap(left[0], right[1]);
    return `${values[0]} and ${values[2]}`;
}
```

Two separate calls to `slice` do not prove that the parts are separate. For two simultaneous changes use one split as above.

```ts {file="meters.ts" refused="LOAN02"}
function swap(first: mut<int32>, last: mut<int32>): void {
    const old = first;
    first = last;
    last = old;
}

export function swapEnds(): void {
    let values = [2, 5, 9];
    let first: mut<Slice<int32>> = values.slice(0, 1);
    let last: mut<Slice<int32>> = values.slice(1);
    swap(first[0], last[1]);
}
```

```errors
swap(first[0], last[1]);
     ^ LOAN02 This access conflicts with a loan that is still live.
```

While a half that can change is still needed, use the two names to reach the elements. Accessing the original list, even to read its count, would conflict with that borrow. Compute the split position from the count before the two borrows start.

```ts {file="trays.ts" call="balance()" gives='"4 and 4"'}
export function balance(): string {
    let trays: int32[] = [3, 5];
    let [a, b]: mut<Slice<int32>> = trays.split(trays.count / 2);
    a[0] += 1;
    b[0] -= 1;
    return `${trays[0]} and ${trays[1]}`;
}
```

## Work on smaller parts in turn

A function can split either half again. Here a report gives each week of a fortnight a separate adjustment. A nested split separates the five working days from the weekend. Each half still belongs to the original array.

```ts {file="shifts.ts" call="shifts()" gives='"9, 5, 10, 6"'}
function add(hours: mut<Slice<int32>>, amount: int32): void {
    for (let i: uint32 = 0; i < hours.count; i += 1) {
        hours[i] += amount;
    }
}

function adjust(week: mut<Slice<int32>>, extra: int32): void {
    let [work, rest]: mut<Slice<int32>> = week.split(5);
    add(work, extra);
    add(rest, extra + 1);
}

export function shifts(): string {
    let hours = [
        8, 8, 8, 8, 8, 3, 3,
        8, 8, 8, 8, 8, 3, 3
    ];

    let [first, second]: mut<Slice<int32>> = hours.split(7);
    adjust(first, 1);
    adjust(second, 2);

    return `${hours[0]}, ${hours[6]}, ${hours[7]}, ${hours[13]}`;
}
```
