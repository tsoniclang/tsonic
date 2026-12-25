---
title: "Fields and containers that must be finished"
description: "Give every stored reservation a way out. Check whether a field is empty before replacing it and whether construction has already made a complete owner."
spec: ["RESOURCES.md", "lld/03-ownership.md", "lld/08-failure.md", "lld/17-arrays.md"]
---

## Finish a field through its owner

A [finish method](finish.md) takes the whole object. It also takes responsibility for each field inside. This order passes the decision to its ticket. After `move(this.ticket)`, the method has no ticket left to use.

```ts {file="order.ts" call="send()" gives='"sent"'}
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

Naming an array of tickets is legal. An empty array holds nothing. A nonempty fixed array would trap its tickets because iterating over the array only lends its elements. The compiler rejects a path that abandons them.

```ts {file="bundle.ts" refused="FINISH02"}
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

An empty array needs no action. For a nonempty order, finish each ticket directly or keep it in an owner such as `Order` above.

```ts {file="issue.ts" call="issued()" gives="2"}
class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

export function issued(): int32 {
    const waiting: Ticket[0] = [];
    let issued = 0;
    for (let i = 0; i < 2; i++) {
        const ticket = new Ticket();
        move(ticket).issue();
        issued++;
    }
    return issued;
}
```

## Fill an optional field

A field that might hold a ticket cannot be overwritten. The new ticket would take the old one's place before anybody had issued it.

```ts {file="overwrite.ts" refused="FINISH02"}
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
        if (this.next !== null) move(this.next).issue();
    }
}
```

```errors
this.next = new Ticket();
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Test the field immediately before filling it. Another call with write access might have installed a ticket since a previous test. To empty a field, [replace](../ownership/replace.md) it with `null` and take responsibility for the old value.

```ts {file="desk.ts" call="orders()" gives="2"}
class Ticket {
    @finish issue(this: owned<Ticket>): void {}
}

class Desk {
    next: Ticket | null;
    constructor() { this.next = null; }

    reserve(this: mut<Desk>): void {
        if (this.next === null) this.next = new Ticket();
    }

    issue(this: mut<Desk>): int32 {
        const old = replace(this.next, null);
        if (old === null) return 0;
        move(old).issue();
        return 1;
    }

    @finish close(this: owned<Desk>): void {
        if (this.next !== null) move(this.next).issue();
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
class Booking {
    seats: int32;
    constructor(seats: int32) {
        this.seats = seats;
        if (seats <= 0) throw new Error("Choose a seat");
    }
    @finish confirm(this: owned<Booking>): void {}
}

export function book(): void {
    const order = new Booking(2);
    move(order).confirm();
}
```

```errors
if (seats <= 0) throw new Error("Choose a seat");
                ^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Check the input first. A rejected count now leaves no booking. A successful constructor hands a complete booking to the caller.

```ts {file="booking.ts" call="[book(0), book(2)]" gives="[false, true]"}
class Booking {
    seats: int32;
    constructor(seats: int32) {
        if (seats <= 0) throw new Error("Choose a seat");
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
