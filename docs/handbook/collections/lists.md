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
    ^ FIELD04 "add" found int32[2] There is no member with this name. The size of an array is fixed. A list has this member, and it has the type string[], as in const names: string[] = [];
```

`count` is missing in the same way: `["p"].count` is `FIELD04`, because the size of an array is part of its type.

In an array of arrays all rows have the same length. If they differ, the same type is needed.

```ts fails CALL02
export function example(): uint32 {
    const lines = [["a", "b"], ["c"]];
    return lines[0].count;
}
```

```errors
const lines = [["a", "b"], ["c"]];
                           ^ CALL02 expected 2 found 1 No signature accepts this number of arguments, or an array has another number of elements.
```

```ts run example() = 2
export function example(): uint32 {
    const lines: string[][] = [["a", "b"], ["c"]];
    return lines[0].count;
}
```

## Operations

| Written | Meaning |
| --- | --- |
| `a.count` | the number of values, a `uint32` |
| `a[i]` | the value at `i`. An index that is too large throws. |
| `a.add(value)` | puts a value at the end |
| `a.insert(i, value)` | puts a value at `i`, which can be the end. The values from there on move down. |
| `a.pop()` | takes the last value out, or gives `null` if there is none |
| `a.remove(i)` | takes the value at `i` out. The values after it move up. |
| `a.exchange(i, j)` | lets the values at `i` and `j` change places. Both positions are checked first. |
| `a.clear()` | releases every element and leaves the list empty |
| `a.reserve(n)` | asks for room for `n` elements in all, without changing the count |
| `a.resize(n, value)` | makes the number of values `n`. New ones are copies of `value`. |

Where the target controls capacity, `reserve` makes room in one allocation if more is needed. On JavaScript a list of bytes reserves room. Other lists evaluate `n` and leave the storage to JavaScript. The storage left after `clear` depends on the target.

A value that is found by a key instead of a number belongs in a [map](maps.md).

`a.slice(start, end)` lends a [part](slices.md) of a list.

`pop` is not there for a list whose values can be `null`, because the result would not say which one was meant.

## A list from other lists

`...` before an array, a list or a [slice](slices.md) puts all its values at this position. The result is a new list, also without a written type.

```ts run example() = "6 ab"
function sum(...values: Slice<int32>): int32 {
    let total: int32 = 0;
    for (const n of values) total += n;
    return total;
}

export function example(): string {
    const numbers = [1, 2];
    const more = [0, ...numbers, 3];
    const letters: string[] = ["a"];
    const all = [...letters, "b"];
    return `${sum(...more)} ${all.join("")}`;
}
```

- The values are copied if they are copied by themselves, such as numbers, texts and records of these. Others are given away with the whole list: `[...move(left), ...move(right)]`.
- `[...a]` copies the elements of `a` into a new list if they are implicitly copyable.
- All sources have the same type of values. `[...bytes]` is no `int32[]` if `bytes` is a `uint8[]`.
- The place cannot ask for a fixed size, as `int32[3]` does, because the number of values is not written.
- A map, a set or a text cannot stand after `...`. Add their values in a loop.

```ts fails BODY04
class Job {
    readonly name: string;
    constructor(name: string) { this.name = copy(name); }
}

export function all(jobs: Job[]): Job[] {
    return [...jobs];
}
```

```errors
return [...jobs];
           ^ BODY04 expected ImplicitlyCopyable found Job This place needs a value of its own, and a value of this type is not copied by itself. Write ...move(…) to give the elements away, or add a copy(…) of each one in a loop.
```

## A list has one owner

The operation `copy(a)` cannot copy a list. It is given away with `move`, and lent to a function that only reads it.

```ts run example() = 3
function count(names: string[]): uint32 { return names.count; }

export function example(): uint32 {
    let names: string[] = ["a", "b"];
    names.add("c");
    return count(names);
}
```

A list is not copied by itself, also not by `return`. A function that makes a list gives it away with `move`.

```ts run evens([1, 2, 3, 4]) = [2, 4]
export function evens(values: int32[]): int32[] {
    let result: int32[] = [];
    for (const n of values) if (n % 2 === 0) result.add(n);
    return move(result);
}
```

## Taking the values out

A loop over a list lends its values. To own them, take them out with `pop` until it gives `null`. The last value comes first.

```ts run example() = 3
class Job {
    readonly name: string;
    constructor(name: owned<string>) { this.name = move(name); }
}

function run(job: owned<Job>): uint32 { return job.name.byteCount; }

export function example(): uint32 {
    let jobs: Job[] = [];
    jobs.add(new Job("a"));
    jobs.add(new Job("bc"));
    let sum: uint32 = 0;
    while (true) {
        const job = jobs.pop();
        if (job === null) return sum;
        sum += run(move(job));
    }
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
     ^ LOAN02 This access conflicts with a loan that is still live.
```

An input can read the list that the method changes, and cannot change it, as for [every method](../ownership/ownership.md#inside-one-statement): `list.remove(list.count - 1)` is fine, and `list.add(list.pop() ?? 0)` is not.

## Release

The values of a list are released with it, the last one first. `clear` and a smaller `resize` use the same order. A value that is replaced by `a[i] = value` is released at that moment.

Values that must be [finished](../failure/finish.md) cannot be in a list.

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

## Going down a tree

A variable cannot go from node to node. A borrow stays at the place where it was made.

```ts fails ACCESS01
class Node {
    children: Node[];
    constructor() { this.children = []; }
}

// ---
export function depth(root: Node): uint32 {
    let depth: uint32 = 1;
    let at: borrow<Node> = root;
    while (at.children.count > 0) {
        at = at.children[0];
        depth += 1;
    }
    return depth;
}
```

```errors
at = at.children[0];
^ ACCESS01 This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only. A borrow stays at its place and cannot be set to another one. Write a new const, or a function that calls itself with the next place.
```

A function that calls itself with the next node does it. This works for reading and, with `mut<Node>`, for changing.

```ts run example() = 3
class Node {
    children: Node[];
    constructor() { this.children = []; }
}

function depth(node: Node): uint32 {
    return node.children.count === 0 ? 1 : depth(node.children[0]) + 1;
}

function extend(node: mut<Node>): void {
    if (node.children.count === 0) node.children.add(new Node());
    else extend(node.children[0]);
}

export function example(): uint32 {
    let root = new Node();
    extend(root);
    extend(root);
    return depth(root);
}
```

The other way is one list with all nodes. A node then holds the positions of others, and a variable with a position can go from node to node.
