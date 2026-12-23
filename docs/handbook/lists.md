# Lists

`T[]` holds any number of values. It can grow and shrink.

```ts run example() = 60
export function example(): int32 {
    let row: int32[] = [10, 20];
    row.add(30);
    let total = 0;
    for (let i: uint32 = 0; i < row.count; i += 1) total += row[i];
    return total;
}
```

Values in brackets are an [array](arrays.md) with a fixed size, unless the place that takes them asks for a list. So a variable needs the type.

```ts fails FIELD04
export function example(): void {
    let row = [10, 20];
    row.add(30);
}
```

```errors
row.add(30);
    ^ FIELD04 This object has no field or method with this name.
```

## Operations

| Written | Meaning |
| --- | --- |
| `a.count` | the number of values, a `uint32` |
| `a[i]` | the value at `i`. An index that is too large throws. |
| `a.add(value)` | puts a value at the end |
| `a.pop()` | takes the last value out, or gives `null` if there is none |
| `a.remove(i)` | takes the value at `i` out. The values after it move up. |
| `a.clear()` | releases all values and keeps the memory |
| `a.reserve(n)` | makes room for `n` values in one step |
| `a.resize(n, value)` | makes the number of values `n`. New ones are copies of `value`. |

A value that is found by a key instead of a number belongs in a [map](maps.md).

`a.slice(start, end)` lends a [part](slices.md) of a list.

`pop` is not there for a list whose values can be `null`, because the result would not say which one was meant.

## A list has one owner

A list cannot be copied. It is given away with `move`, and lent to a function that only reads it.

```ts run example() = 3
function count(names: string[]): uint32 { return names.count; }

export function example(): uint32 {
    let names: string[] = ["a", "b"];
    names.add("c");
    return count(names);
}
```

## Loans end when the list changes

A list can move its values when it grows. So a loan of a value cannot be used after that.

```ts fails LOAN02
function read(s: string): void {}

export function example(names: mut<string[]>): void {
    const first: borrow<string> = names[0];
    names.add("x");
    read(first);
}
```

```errors
read(first);
     ^ LOAN02 A loan is used after its place changed, or outlives what it refers to.
```

The list is lent before the inputs are read, as for every method. Read what comes from the list first.

```ts fails ACCESS03
export function example(row: mut<uint32[]>): void {
    row.add(row.count);
}
```

```errors
row.add(row.count);
        ^ ACCESS03 Overlapping accesses require incompatible permissions.
```

## Release

The values of a list are released with it, the last one first. `clear` and a smaller `resize` use the same order. A value that is replaced by `a[i] = value` is released at that moment.

Values that must be [finished](finish.md) cannot be in a list.

## Lists in classes

The values are not stored in the object itself. So a class can contain a list of its own objects.

```ts run example() = 2
class Node {
    children: Node[];
    constructor() { this.children = []; }
}

export function example(): uint32 {
    let root = new Node();
    root.children.add(new Node());
    root.children.add(new Node());
    return root.children.count;
}
```
