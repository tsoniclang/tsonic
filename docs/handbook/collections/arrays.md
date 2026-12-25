# Fixed arrays and checked indexes

`T[N]` holds exactly `N` values. The size is part of the type.

```ts run example() = 60
function sum<N extends comptime<uint32>>(row: int32[N]): int32 {
    let total = 0;
    for (let i: uint32 = 0; i < N; i += 1) total += row[i];
    return total;
}

export function example(): int32 {
    const row: int32[3] = [10, 20, 30];
    return sum(row);
}
```

## Making one

Write the values in brackets. The type of the elements comes from the place that takes the array: a variable with a type, a parameter, a result. Without such a type it is the type of the elements, and numbers take their [usual types](../basics/numbers.md#writing-a-number).

`new T[N]()` makes one without values. Numbers start at zero, booleans at `false` and types with `null` at `null`. Other types have no such start, so their values must be given.

```ts fails CALL02
class Point {
    x: int32;
    constructor(x: int32) { this.x = x; }
}

export function example(): void {
    const points = new Point[4]();
}
```

```errors
const points = new Point[4]();
               ^ CALL02 expected 4 found 0 No signature accepts this number of arguments, or an array has another number of elements.
```

The array owns its elements. Where the target controls the layout, 1000 values of type `float32` need 4000 bytes for the numbers. JavaScript uses a `Uint8Array` for bytes and ordinary arrays for other numbers.

## Indexes

An index is a `uint32`. Every access is checked, and an index that is too large throws. An array never gives `undefined`.

```ts run [example(1), example(7)] = [20, -1]
function read(row: int32[3], i: uint32): int32 {
    try { return row[i]; }
    catch (error) { return -1; }
}

export function example(i: uint32): int32 {
    return read([10, 20, 30], i);
}
```

An index that the compiler knows is checked by the compiler.

```ts fails INDEX01
export function example(row: int32[3]): int32 {
    return row[3];
}
```

```errors
return row[3];
           ^ INDEX01 expected 3 found 3 The index is outside the collection bounds.
```

## An index that is known to fit

`Index<N>` is a number below `N`. The only way to get one is `Index.from`, which gives `null` if the number is too large.

```ts run [example(1), example(7)] = [20, 0]
function read(row: int32[3], i: uint32): int32 {
    const index = Index.from<3>(i);
    if (index === null) return 0;
    return row[index];        // needs no check
}

export function example(i: uint32): int32 {
    return read([10, 20, 30], i);
}
```

The number is tested once. After that, any array of the same size can be read with it without another test, and the type says so. A function that takes an `Index<N>` cannot be called with a wrong index.

## Elements are places

An element can be changed and lent out like a field.

```ts run example() = 15
function raise(n: mut<int32>, by: int32): void { n += by; }

export function example(): int32 {
    let row: int32[3] = [10, 20, 30];
    raise(row[0], 5);
    return row[0];
}
```

Two elements can be changed at the same time if the compiler can see that they are different.

```ts run example() = 20
function exchange(a: mut<int32>, b: mut<int32>): void {
    const old = a;
    a = b;
    b = old;
}

export function example(): int32 {
    let row: int32[3] = [10, 20, 30];
    exchange(row[0], row[1]);
    return row[0];
}
```

```ts fails ACCESS03
function exchange(a: mut<int32>, b: mut<int32>): void {
    const old = a;
    a = b;
    b = old;
}

// ---
export function example(row: mut<int32[3]>, i: uint32, j: uint32): void {
    exchange(row[i], row[j]);    // i and j could be equal
}
```

```errors
exchange(row[i], row[j]);    // i and j could be equal
                 ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away.
```

`exchange` lets two elements change places. The two positions can be equal, and both are checked before anything changes.

```ts run example() = 31
export function example(): int32 {
    let row: int32[2] = [1, 3];
    row.exchange(0, 1);
    return row[0] * 10 + row[1];
}
```

## Arrays of arrays

```ts run example() = 5
export function example(): int32 {
    let grid: int32[2][2] = [[1, 2], [3, 4]];
    grid[1][0] += 2;
    return grid[1][0];
}
```

## Restrictions

- The size never changes. A [list](lists.md) can grow.
- There is no `length`. The size is `N`.
- An element cannot be moved out of an array, because that would leave a hole. Copy it, or replace it.
- An array cannot be copied with `copy`.
- `[]` needs a place whose type gives the elements, as in `const none: int32[0] = [];`.
