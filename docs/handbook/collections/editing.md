---
title: "Insert, remove and take elements"
description: "Choose a list operation by where an item belongs and whether you need the old value. Removing an item closes the gap."
spec: ["lld/17-arrays.md", "RESOURCES.md", "OWNERSHIP.md"]
---

## Insert an item

Use `insert` to put a value at a specific [list](lists.md) index. An item already there moves one position to the right, along with every item after it. Inserting at the count appends an item.

```ts {file="route.ts" call="trip()" gives='"Port, Market, Park, Museum"'}
export function trip(): string {
    let stops: string[] = ["Port", "Park"];
    stops.insert(1, "Market");
    stops.insert(stops.len(), "Museum");
    return stops.join(", ");
}
```

An index beyond the count [raises an error](../errors/throwing.md). The operation leaves the list unchanged. The new value has already been evaluated, so its [cleanup](../errors/cleanup.md) still runs if it needs one.

```ts {file="route.ts" call="insertAt(4)" throws="The index is out of range"}
export function insertAt(position: uint32): void {
    let stops: string[] = ["Port", "Park"];
    stops.insert(position, "Market");
}
```

## Take out a value

Use `remove` for a specific item. It returns the old value and shifts the remaining items to the left. Here the second stop becomes the first. Removing at the count fails because no item is there.

```ts {file="next.ts" call="route()" gives='"Left Port, next Market"'}
export function route(): string {
    let stops: string[] = ["Port", "Market", "Park"];
    const previous = stops.remove(0);
    return "Left " + previous + ", next " + stops[0];
}
```

Use `pop` for the last item. It returns [null](../basics/absence.md) on an empty list.

```ts {file="undo.ts" call="undo()" gives='"pen, brush, empty"'}
export function undo(): string {
    let tools: string[] = ["brush", "pen"];
    const first = tools.pop() ?? "empty";
    const second = tools.pop() ?? "empty";
    const third = tools.pop() ?? "empty";
    return `${first}, ${second}, ${third}`;
}
```

A list whose elements can be `null` has no `pop`. An empty list would give the same result as a present but missing item. Test the count, then use `remove`.

```ts {file="readings.ts" call="last()" gives='"No reading"'}
export function last(): string {
    let readings: (int32 | null)[] = [7, null];
    if (readings.len() === 0) {
        return "No entries";
    }
    const value = readings.remove(readings.len() - 1);
    if (value === null) { return "No reading"; }
    return `${value}`;
}
```

## Replace an item without changing the count

Moving an item directly out of its place would leave a hole. Use [replace](../ownership/replace.md) to give the list a new item as you take the old one.

```ts {file="stop.ts" call="rename()" gives='"Park became Garden"'}
import { replace } from "common:ownership";

export function rename(): string {
    let stops: string[] = ["Market", "Park"];
    const old = replace(stops[1], "Garden");
    return old + " became " + stops[1];
}
```

To switch the positions of two items, use `swap`. The operation checks both indexes before either item moves. Equal valid indexes leave the list unchanged.

```ts {file="route.ts" call="reverse()" gives='"Pier, Bridge, Port"'}
export function reverse(): string {
    let stops: string[] = ["Port", "Bridge", "Pier"];
    stops.swap(0, 2);
    return stops.join(", ");
}
```

## Finish one change before starting another

The arguments of a call can read the list that the call will change, as in `stops.insert(stops.len(), "Museum")`. An argument cannot itself change that same list.

```ts {file="stack.ts" refused="ACCESS03"}
export function restore(): uint32 {
    let pages: uint32[] = [1, 2];
    pages.push(pages.pop() ?? 0);
    return pages.len();
}
```

```errors
pages.push(pages.pop() ?? 0);
          ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away. Get this value in a statement before, and put it into a const.
```

Put the first operation in a separate statement so that the change is complete before the next call starts.

```ts {file="stack.ts" call="restore()" gives="2"}
export function restore(): uint32 {
    let pages: uint32[] = [1, 2];
    const restored = pages.pop() ?? 0;
    pages.push(restored);
    return pages.len();
}
```

## Remove several elements in one pass

Removing an item in the middle shifts all later items. Repeating that step can move the same item many times. For a list of numbers, keep a second index for the next place to write. Copy each retained item at most once. Then shrink the list to the number of items kept.

```ts {file="temperatures.ts" call="readings()" gives='"8, 3, 7"'}
function keepPositive(items: mut<int32[]>): void {
    let write: uint32 = 0;
    for (let read: uint32 = 0; read < items.len(); read += 1) {
        const value = items[read];
        if (value > 0) {
            items[write] = value;
            write += 1;
        }
    }
    items.resize(write, 0);
}

export function readings(): string {
    let data: int32[] = [8, 0, 3, -1, 7];
    keepPositive(data);
    return `${data[0]}, ${data[1]}, ${data[2]}`;
}
```
