# Parts of arrays and lists

`Slice<T>` is a part of an [array](arrays.md) or a [list](lists.md). A function that takes one works with both, and nothing is copied.

```ts run example() = 65
function sum(data: Slice<int32>): int32 {
    let total = 0;
    for (const item of data) total += item;
    return total;
}

export function example(): int32 {
    const row: int32[3] = [1, 2, 3];
    const list: int32[] = [10, 20, 30];
    return sum(row) + sum(list) - sum(list.slice(0, 1)) + sum(row.slice(2)) + sum([6]);
}
```

`a.slice(start, end)` is the part from `start` up to `end`, without the element at `end`. `a.slice(start)` goes to the last element. The numbers are checked when the part is made. A wrong one throws.

`data.count` is the number of elements. `data[0]` is the first element of the part.

## Changing the elements

The place that takes the part says whether its elements can change. An input `mut<Slice<T>>` can change them, but not how many there are.

```ts run example() = 17
function fill(data: mut<Slice<int32>>, value: int32): void {
    for (let i: uint32 = 0; i < data.count; i += 1) data[i] = value;
}

export function example(): int32 {
    let row: int32[] = [3, 0, 0];
    fill(row.slice(1), 7);
    return row[0] + row[1] + row[2];
}
```

`data.exchange(i, j)` lets two elements of such a part change places.

A variable has a part for reading, unless its type says something else: `let part: mut<Slice<int32>> = row.slice(1);`.

## A part is lent

The elements stay in the array or the list. So `Slice<T>` stands only where something is lent: as a parameter, or inside of `borrow<…>` and `mut<…>`. It cannot be stored by itself.

```ts fails SIG11
class Reader {
    data: Slice<int32>;
    constructor(data: Slice<int32>) { this.data = data; }
}
```

```errors
data: Slice<int32>;
      ^ SIG11 This type has no size, so it can only be lent.
```

While a part is used, its list cannot grow or shrink.

```ts fails LOAN02
export function example(row: mut<int32[]>): int32 {
    const part = row.slice(1);
    row.add(3);
    return part[0];
}
```

```errors
return part[0];
       ^ LOAN02 This access conflicts with a loan that is still live.
```

A function returns a part with its [origin](../ownership/origins.md).

```ts run example() = 2
function rest(data: Slice<int32>): borrow<Slice<int32>, data> { return data.slice(1); }

export function example(): int32 {
    const row: int32[] = [1, 2, 3];
    return rest(row)[0];
}
```

Two parts from two calls of `slice` cannot both be changed at the same time, even if they have no element in common.

## `split`

`split` makes two parts at once: the elements before a position, and those from the position on. Both can be used at the same time.

```ts run example() = 60
export function example(): int32 {
    let row: int32[] = [1, 2, 3, 4];
    let [low, high]: mut<Slice<int32>> = row.split(2);
    low[0] = 10;
    high[0] = 20;
    low[1] = high[0] + low[0];
    return row[0] + row[1] + row[2];
}
```

The type after the names is that of each part. As for one part, `let` and `mut<…>` together say that elements are changed. Without the type both parts read.

The two parts need names in the same statement. One of them can be left out: `const [, rest] = row.split(1);`.

The position can be 0 or the count. Then one part is empty. A position beyond the count throws an error. While a part that can change is used, the list itself cannot be read or changed.

A part can be split again. In a loop, each round splits a new part:

```ts run example() = 22
function fill(part: mut<Slice<int32>>, value: int32): void {
    for (let i: uint32 = 0; i < part.count; i += 1) part[i] = value;
}

export function example(): int32 {
    let row: int32[] = [0, 0, 0, 0, 0];
    for (let start: uint32 = 0; start + 2 < row.count; start += 2) {
        let [block, rest]: mut<Slice<int32>> = row.slice(start).split(2);
        fill(block, 5);
        rest[0] = 2;
    }
    return row[0] + row[1] + row[2] + row[3] + row[4];
}
```

`split` of a text gives a list of texts and is described in [text](../basics/text.md).
