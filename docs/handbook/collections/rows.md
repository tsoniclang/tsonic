---
title: "Arrays of arrays"
description: "Use one pair of brackets for each dimension. Read the sizes in the same order as the indexes, starting with the outside."
spec: ["lld/17-arrays.md", "GENERICS.md"]
---

## Put three seats in each of two rows

The first size in `int32[2][3]` counts rows. The second counts the numbers in a row. Read the last seat in the second row with indexes 1 and 2, because both start at zero.

```ts {file="seats.ts" call="lastSeat()" gives="23"}
export function lastSeat(): int32 {
    const seats: int32[2][3] = [
        [11, 12, 13],
        [21, 22, 23]
    ];
    return seats[1][2];
}
```

Each row must have exactly three seats. The message below is about the second row, where the compiler expected three elements and found two.

```ts {file="seats.ts" refused="CALL02"}
export function lastSeat(): int32 {
    const seats: int32[2][3] = [
        [11, 12, 13],
        [21, 22]
    ];
    return seats[1][2];
}
```

```errors
[21, 22]
^ CALL02 expected 3 found 2 No signature accepts this number of arguments, or an array has another number of elements.
```

## Give a row a name

An [alias](../types/aliases.md) gives a complete type a short name. After the alias, `Row[2]` asks for two rows of that type.

```ts {file="totals.ts" call="booked()" gives="6"}
type Row = int32[3];

function total(row: Row): int32 {
    return row[0] + row[1] + row[2];
}

export function booked(): int32 {
    const rooms: Row[2] = [[1, 1, 0], [2, 0, 2]];
    return total(rooms[0]) + total(rooms[1]);
}
```

Parentheses also group a type. With `(int32[2])[3]` the element is a complete pair and there are three pairs.

```ts {file="points.ts" call="height()" gives="9"}
export function height(): int32 {
    const points: (int32[2])[3] = [[3, 1], [5, 7], [8, 9]];
    return points[2][1];
}
```

## Change a single row

An array made by `new` starts with a distinct row at every position. Here all seats begin free. Booking the first seat in row zero leaves the first seat of row one free.

```ts {file="booking.ts" call="stillFree()" gives="true"}
export function stillFree(): boolean {
    let taken = new boolean[2][3]();
    taken[0][0] = true;
    return !taken[1][0];
}
```

## Choose which size may grow

Empty brackets mean a [list](lists.md). In a list of rows each row is still three seats wide. Adding a row changes the number of rows only.

```ts {file="hall.ts" call="added()" gives="2"}
export function added(): uint32 {
    let hall: int32[][3] = [[11, 12, 13]];
    hall.push([21, 22, 23]);
    return hall.len();
}
```

In an array of lists, each row can grow independently. There are always two rows here.

```ts {file="queues.ts" call="waiting()" gives='"2 and 1"'}
export function waiting(): string {
    let queues: string[2][] = [[], []];
    queues[0].push("Nia");
    queues[0].push("Alex");
    queues[1].push("Sam");
    return `${queues[0].len()} and ${queues[1].len()}`;
}
```

## Count the free seats in a hall

A [loop over the hall](../functions/for-of.md) reads one row at a time. Each inner loop reads the seats of that row. The function can take different numbers of rows and seats because both counts are [known at compile time](../generics/values.md).

```ts {file="hall.ts" call="freeSeats()" gives="3"}
import { comptime } from "lang:comptime";

function free<R extends comptime<uint32>, C extends comptime<uint32>>(
    taken: boolean[R][C]
): uint32 {
    let available: uint32 = 0;

    for (const row of taken) {
        for (const seat of row) {
            if (!seat) {
                available += 1;
            }
        }
    }

    return available;
}

export function freeSeats(): uint32 {
    let hall = new boolean[2][3]();
    hall[0][0] = true;
    hall[0][1] = true;
    hall[1][2] = true;

    const remaining = free(hall);
    return remaining;
}
```
