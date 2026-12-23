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
       ^ LOAN02 A loan is used after its place changed, or outlives what it refers to.
```

A function returns a part with its [origin](origins.md).

```ts run example() = 2
function rest(data: Slice<int32>): borrow<Slice<int32>, data> { return data.slice(1); }

export function example(): int32 {
    const row: int32[] = [1, 2, 3];
    return rest(row)[0];
}
```

Two parts of the same list cannot both be changed at the same time, even if they have no element in common.
