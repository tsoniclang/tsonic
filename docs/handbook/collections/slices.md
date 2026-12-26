---
title: "Slices"
description: "A slice gives access to part of an array or list without copying its elements. Use a slice when a function needs the values and does not need to change how many there are."
spec: ["lld/17-arrays.md", "OWNERSHIP.md"]
---

## Take part of a list

Pass the index of the first element to include and the first index to leave out. The indexes in the slice start at zero. The `count` is the number of items in that part.

```ts {file="days.ts" call="middle()" gives='"2 days from Tue"'}
export function middle(): string {
    const days: string[] = ["Mon", "Tue", "Wed", "Thu"];
    const part = days.slice(1, 3);
    return `${part.count} days from ${part[0]}`;
}
```

Omit the second index to continue to the end. The last position can equal the count, so a slice can be empty. The program checks each boundary when the slice is made. The compiler refuses a boundary it knows is too large. At run time a boundary beyond the count raises the same [error](../errors/throwing.md) as an invalid index.

```ts {file="tail.ts" call="[tail(1), tail(3)]" gives="[2, 0]"}
export function tail(start: uint32): uint32 {
    const days = ["Mon", "Tue", "Wed"];
    return days.slice(start).count;
}
```

The end cannot precede the start.

```ts {file="range.ts" call="part(2, 1)" throws="The end is before the start"}
export function part(from: uint32, to: uint32): uint32 {
    const days = ["Mon", "Tue", "Wed"];
    return days.slice(from, to).count;
}
```

## Read arrays and lists with the same function

An input of type `Slice<int32>` reads a run of integers. A whole [array](arrays.md) or [list](lists.md) fits that input directly. The element type has to match exactly. A type alias can give the slice a shorter name.

```ts {file="readings.ts" call="total()" gives="20"}
type Readings = Slice<int32>;

function sum(data: Readings): int32 {
    let result = 0;
    for (const item of data) { result += item; }
    return result;
}

export function total(): int32 {
    const morning = [1, 2, 3];
    const evening: int32[] = [4, 5];
    return sum(morning) + sum(evening) + sum(evening.slice(1));
}
```

## Change part of the original

A TypeScript array's `slice` method copies elements. A Tsonic slice [borrows](../ownership/ownership.md) the originals. The type receiving the slice decides whether they can change. With no annotation a local takes a slice for reading.

Write `mut<Slice<int32>>` to allow changes. Here the function can set the readings to zero. It cannot grow the list or give the caller a different slice.

```ts {file="reset.ts" call="reset()" gives='"4, 0, 0"'}
function clear(data: mut<Slice<int32>>): void {
    for (let i: uint32 = 0; i < data.count; i += 1) {
        data[i] = 0;
    }
}

export function reset(): string {
    let days: int32[] = [4, 8, 3];
    clear(days.slice(1, days.count));
    return `${days[0]}, ${days[1]}, ${days[2]}`;
}
```

A `const` source cannot supply a slice for change. Declare the source with `let` as in the example above.

```ts {file="reset.ts" refused="ACCESS01"}
function mark(data: mut<Slice<int32>>): void {
    data[0] = 1;
}

export function reset(): void {
    const days = [4, 8, 3];
    mark(days.slice(1));
}
```

```errors
mark(days.slice(1));
     ^ ACCESS01 This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

## End the borrow before changing the list

While a slice for reading is still in use, the list cannot change, grow, shrink or move. A slice for change excludes other access to the source, even to read its count. Use [split](split.md) if two parts must be changed together.

```ts {file="queue.ts" refused="LOAN02"}
export function first(): string {
    let names: string[] = ["Ina", "Sam"];
    const opening = names.slice(0, 1);
    names.add("Avi");
    return opening[0];
}
```

```errors
return opening[0];
       ^ LOAN02 This access conflicts with a loan that is still live.
```

Read the name before the list changes. The last read of `opening` ends the borrow.

```ts {file="queue.ts" call="first()" gives='"Ina"'}
export function first(): string {
    let names: string[] = ["Ina", "Sam"];
    const opening = names.slice(0, 1);
    const name = opening[0];
    names.add("Avi");
    return name;
}
```

## Return a slice of an input

A slice has no storage of its own. The type `borrow<Slice<string>, lines>` tells the caller that the result still uses the input called `lines`. The original array must outlive this [returned borrow](../ownership/returns.md).

```ts {file="heading.ts" call="table()" gives='"Tea, Coffee"'}
function entries(lines: Slice<string>): borrow<Slice<string>, lines> {
    if (lines.count === 0) { return lines; }
    return lines.slice(1);
}

export function table(): string {
    const lines = ["Drink", "Tea", "Coffee"];
    return entries(lines).join(", ");
}
```

A plain `Slice<T>` can be a reading input. Elsewhere use it directly inside `borrow` or `mut`. It cannot be owned, copied into a field by itself, stored in a union or used as a generic argument. A slice cannot be kept across [await](../concurrency/borrows.md) or [yield](../concurrency/sequences.md).

```ts {file="heading.ts" refused="SIG11"}
function entries(lines: Slice<string>): Slice<string> {
    return lines.slice(1);
}
```

```errors
function entries(lines: Slice<string>): Slice<string> {
                                        ^ SIG11 This type has no size, so it can only be lent.
```

## Reverse one part of a route

A driver visits the first and last stops in order, but visits the stops in between in reverse. This function exchanges pairs of stops from the outside in. It checks for an empty slice before subtracting from its unsigned count.

```ts {file="route.ts" call="trip()" gives='"Home, Park, Library, Pier, School"'}
function reverse(part: mut<Slice<string>>): void {
    if (part.count === 0) { return; }

    let first: uint32 = 0;
    let last = part.count - 1;
    while (first < last) {
        part.exchange(first, last);
        first += 1;
        last -= 1;
    }
}

export function trip(): string {
    let stops: string[] = [
        "Home",
        "Pier",
        "Library",
        "Park",
        "School"
    ];

    const end = stops.count - 1;
    reverse(stops.slice(1, end));

    return stops.join(", ");
}
```
