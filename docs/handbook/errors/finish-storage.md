---
title: "Fields and containers that must be finished"
description: "Give every stored reservation a way out. Check whether a field is empty before replacing it and whether construction has already made a complete owner."
spec: ["RESOURCES.md", "lld/03-ownership.md", "lld/08-failure.md", "lld/17-arrays.md"]
---

## Finish a field through its owner

A [finish method](finish.md) takes the whole object. It also takes responsibility for each field inside. This order passes the decision to its ticket. After `move(this.ticket)`, the method has no ticket left to use.

```ts {file="order.ts" call="send()" gives='"sent"'}
import { finish } from "lang:classes";

class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

class Order {
    ticket: Ticket;
    constructor(ticket: owned<Ticket>) { this.ticket = move(ticket); }

    @finish
    send(this: owned<Order>): void {
        move(this.ticket).issue();
    }
}

export function send(): string {
    const order = new Order(new Ticket());
    move(order).send();
    return "sent";
}
```

The method has already consumed its receiver on entry, so trying to finish the same `this` again gives `FINISH03`.

## Give each item a way out

An empty fixed array has no tickets to issue. An array with one ticket has one duty. Following the array to the end of the block without issuing that ticket loses it.

```ts {file="bundle.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

export function bundle(): void {
    const tickets: Ticket[1] = [new Ticket()];
}
```

```errors
}
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

A loop over an array lends each ticket. To give each one an owner, [take the whole array apart](../functions/destructuring.md) with a pattern and `move`. Each ticket records its issue by changing the number that belongs to it.

```ts {file="issue.ts" call="issued()" gives="2"}
import { finish } from "lang:classes";

class Ticket {
    count: mut<int32>;
    constructor(count: mut<int32>) { this.count = count; }
    @finish issue(this: owned<Ticket>): void { this.count += 1; }
}

export function issued(): int32 {
    let adults = 0;
    let children = 0;
    {
        const tickets: Ticket[2] = [
            new Ticket(adults), new Ticket(children)
        ];
        const [adult, child] = move(tickets);
        move(adult).issue();
        move(child).issue();
    }
    return adults + children;
}
```

A [list](../collections/lists.md) cannot hold such tickets. Even an empty `Ticket[]` gives `FINISH02`. Storing a ticket in a [map](../collections/maps.md) also gives `FINISH02`, even with a removal on the very next line.

## Fill an optional field

A field that might hold a ticket cannot be overwritten. The new ticket would take the old one's place before anybody had issued it.

```ts {file="overwrite.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

class Desk {
    next: Ticket | null;
    constructor() { this.next = null; }

    reserve(this: mut<Desk>): void {
        this.next = new Ticket();
    }

    @finish close(this: owned<Desk>): void {
        if (this.next !== null) {
            move(this.next).issue();
        }
    }
}
```

```errors
this.next = new Ticket();
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

A call with [write access](../ownership/ownership.md) can change the answer to an earlier test. A ticket might already be waiting when the next line tries to install one.

```ts {file="offer.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

function offer(place: mut<Ticket | null>, ready: boolean): void {
    if (ready && place === null) {
        place = new Ticket();
    }
}

export function book(ready: boolean): void {
    let place: Ticket | null = null;
    if (place === null) {
        offer(place, ready);
        place = new Ticket();
    }
    if (place !== null) { move(place).issue(); }
}
```

```errors
place = new Ticket();
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

```ts {file="check.ts" call="[book(true), book(false)]" gives="[false, true]"}
import { finish } from "lang:classes";

class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

function offer(place: mut<Ticket | null>, ready: boolean): void {
    if (ready && place === null) {
        place = new Ticket();
    }
}

export function book(ready: boolean): boolean {
    let place: Ticket | null = null;
    offer(place, ready);
    const needed = place === null;
    if (place === null) { place = new Ticket(); }
    if (place !== null) { move(place).issue(); }
    return needed;
}
```

Test the field immediately before filling it. Another call with write access might have installed a ticket since a previous test. To empty a field, [replace](../ownership/replace.md) it with `null` and take responsibility for the old value.

```ts {file="desk.ts" call="orders()" gives="2"}
import { finish } from "lang:classes";
import { replace } from "common:ownership";

class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

class Desk {
    next: Ticket | null;
    constructor() { this.next = null; }

    reserve(this: mut<Desk>): void {
        if (this.next === null) {
            this.next = new Ticket();
        }
    }

    issue(this: mut<Desk>): int32 {
        const old = replace(this.next, null);
        if (old === null) { return 0; }
        move(old).issue();
        return 1;
    }

    @finish close(this: owned<Desk>): void {
        if (this.next !== null) {
            move(this.next).issue();
        }
    }
}

export function orders(): int32 {
    let desk = new Desk();
    desk.reserve();
    desk.reserve();
    const first = desk.issue();
    desk.reserve();
    const second = desk.issue();
    move(desk).close();
    return first + second;
}
```

## Validate before construction finishes

The last assignment to a required field can create a complete owner. If the next line throws, the caller never receives that owner and cannot finish it.

```ts {file="late.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Booking {
    seats: int32;
    constructor(seats: int32) {
        this.seats = seats;
        if (seats <= 0) {
            throw new Error("Choose a seat");
        }
    }
    @finish confirm(this: owned<Booking>): void {}
}

export function book(): void {
    const order = new Booking(2);
    move(order).confirm();
}
```

```errors
throw new Error("Choose a seat");
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Check the input first. A rejected count now leaves no booking. A successful constructor hands a complete booking to the caller.

```ts {file="booking.ts" call="[book(0), book(2)]" gives="[false, true]"}
import { finish } from "lang:classes";

class Booking {
    seats: int32;
    constructor(seats: int32) {
        if (seats <= 0) {
            throw new Error("Choose a seat");
        }
        this.seats = seats;
    }
    @finish confirm(this: owned<Booking>): void {}
}

export function book(seats: int32): boolean {
    try {
        const order = new Booking(seats);
        move(order).confirm();
        return true;
    } catch {
        return false;
    }
}
```
