---
title: "Moving one field"
description: "A field can transfer its value to another owner while the rest of the object stays in place. Put a new value in the field before using or releasing the whole object."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/20-records-and-patterns.md", "lld/04-unions.md"]
---

## Take one part of a record

The dispatch desk takes the list of orders and leaves the desk number alone. The list now belongs to `batch`. Filling the field again makes the desk complete.

```ts {file="dispatch.ts" call='dispatch()' gives='"desk 3 sent 2"'}
type Desk = { number: int32, orders: string[] };

export function dispatch(): string {
    let desk: Desk = { number: 3, orders: ["tea", "milk"] };
    const batch = move(desk.orders);
    const number = desk.number;
    desk.orders = [];
    return `desk ${number} sent ${batch.len()}`;
}
```

The field must be writable. A `readonly` field cannot be taken and filled again. Only the moved part is missing. A different field can be read. Passing the entire desk to another function requires all fields.

## Restore the field on every path

An early return releases the local desk. The compiler reports the path where the field would still be empty.

```ts {file="hole.ts" refused="MOVE02"}
type Desk = { orders: string[] };

export function dispatch(): uint32 {
    let desk: Desk = { orders: ["tea"] };
    const batch = move(desk.orders);
    return batch.len();
}
```

```errors
return batch.len();
^ MOVE02 Restore the moved part before using the containing value or leaving it for cleanup.
```

Restore the field before returning, as in the first example. Replacing the entire desk cannot fill a missing field because replacing a desk first releases the old one.

## Prepare a replacement before taking the old value

A failure can leave the function just like a return. The new list might never arrive here.

```ts {file="failure.ts" refused="MOVE02"}
type Desk = { orders: string[] };

function load(open: boolean): string[] {
    if (!open) { throw new Error("Closed"); }
    return ["bread"];
}

export function refresh(open: boolean): uint32 {
    let desk: Desk = { orders: ["tea"] };
    const batch = move(desk.orders);
    desk.orders = load(open);
    return batch.len();
}
```

```errors
desk.orders = load(open);
              ^ MOVE02 Restore the moved part before using the containing value or leaving it for cleanup.
```

Use [replace](replace.md) to keep the old value in place until the new one is ready.

```ts {file="refresh.ts" call='refresh(true)' gives='1'}
import { replace } from "common:ownership";

type Desk = { orders: string[] };

function load(open: boolean): string[] {
    if (!open) { throw new Error("Closed"); }
    return ["bread"];
}

export function refresh(open: boolean): uint32 {
    let desk: Desk = { orders: ["tea"] };
    const batch = replace(desk.orders, load(open));
    return batch.len();
}
```

## Keep borrowed values complete

A writable borrow allows replacement. It cannot give up ownership of just a field. Use `replace` for a change through a borrow.

```ts {file="loan.ts" refused="MOVE01"}
type Desk = { orders: string[] };

function drain(desk: mut<Desk>): string[] {
    return move(desk.orders);
}
```

```errors
return move(desk.orders);
            ^ MOVE01 The source does not grant ownership for this move.
```

## Represent an empty position

A missing value represented by `null` is different from a field left empty by a move. It is a complete value the owner can read and release.

```ts {file="empty.ts" call='pages()' gives='2'}
import { replace } from "common:ownership";

type Tray = { pages: string[] | null };

function collect(tray: mut<Tray>): string[] | null {
    return replace(tray.pages, null);
}

export function pages(): uint32 {
    let tray: Tray = { pages: ["one", "two"] };
    const old = collect(tray);
    if (old === null) { return 0; }
    return old.len();
}
```

A union keeps one ownership state for the entire active member. Even after a test you cannot move just one field from it. Neither can you move one element out of an array by index. Replace the element or take the whole value.
