---
title: "Values that must be finished"
description: "Make each caller decide how an operation ends. A transaction has to be committed, rolled back or handed to someone who will decide."
spec: ["RESOURCES.md", "lld/03-ownership.md", "lld/08-failure.md"]
---

## Make a decision on each path

A [cleanup method](cleanup.md) works when there is one safe action. A transaction may need a choice. Mark the methods that make that choice with `@finish`. Each method consumes its object, so call it on [`move(transaction)`](../ownership/ownership.md).

```ts {file="save.ts" call="[save(true), save(false)]" gives="[15, 0]"}
import { finish } from "lang:classes";

class Transfer {
    balance: mut<int32>;
    constructor(balance: mut<int32>) { this.balance = balance; }

    @finish
    commit(this: owned<Transfer>): void { this.balance += 15; }

    @finish
    cancel(this: owned<Transfer>): void {}
}

export function save(accepted: boolean): int32 {
    let account = 0;
    const transaction = new Transfer(account);
    if (accepted) {
        move(transaction).commit();
    }
    else {
        move(transaction).cancel();
    }
    return account;
}
```

Each method takes only the object, returns `void` and cannot wait for a task. A class can have one or more of these methods. It cannot also have `@drop`. If a finish method throws, the caller has already given up the object. There is no automatic retry.

## Find the forgotten path

Here the caller can decline the request, and that path forgets to finish it.

```ts {file="request.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Request {
    @finish approve(this: owned<Request>): void {}
    @finish decline(this: owned<Request>): void {}
}

export function decide(accepted: boolean): void {
    const pending = new Request();
    if (accepted) { move(pending).approve(); }
}
```

```errors
}
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Put the decision in a function that takes ownership. It now has the same duty as the original caller. An ordinary method taking ownership has that duty too.

```ts {file="request.ts" call="process(false)" gives='"declined"'}
import { finish } from "lang:classes";

class Request {
    @finish approve(this: owned<Request>): void {}
    @finish decline(this: owned<Request>): void {}
}

function decide(pending: owned<Request>, accepted: boolean): string {
    if (accepted) {
        move(pending).approve();
        return "approved";
    }
    move(pending).decline();
    return "declined";
}

export function process(accepted: boolean): string {
    const pending = new Request();
    return decide(move(pending), accepted);
}
```

## Account for errors

Division by zero could leave this reservation open. The compiler points at the operation that can fail.

```ts {file="tickets.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Reservation {
    @finish book(this: owned<Reservation>): void {}
}

export function tickets(seats: int32, groups: int32): int32 {
    const hold = new Reservation();
    const each = seats / groups;
    move(hold).book();
    return each;
}
```

```errors
const each = seats / groups;
             ^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Do the calculation first. When the division fails, the reservation does not exist yet.

```ts {file="tickets.ts" call="tickets(24, 3)" gives="8"}
import { finish } from "lang:classes";

class Reservation {
    @finish book(this: owned<Reservation>): void {}
}

export function tickets(seats: int32, groups: int32): int32 {
    const each = seats / groups;
    const hold = new Reservation();
    move(hold).book();
    return each;
}
```

Watch [argument and return order](release-order.md) too. A later argument can fail after an earlier one moved a reservation. A `finally` can hide a return. A task can close while it waits. None of those exits may abandon a reservation.

## Hold an optional request

A [union](../types/unions.md) that might hold a request still carries the duty. Test the value directly. Where the compiler knows it is `null`, nothing needs finishing.

Saving the answer to the test in a boolean loses the connection to the request. Here the compiler cannot prove that the early return leaves nothing to finish.

```ts {file="remember.ts" refused="FINISH02"}
import { finish } from "lang:classes";

class Reservation {
    @finish book(this: owned<Reservation>): void {}
}

export function complete(hold: owned<Reservation | null>): void {
    const empty = hold === null;
    if (empty) { return; }
    if (hold !== null) { move(hold).book(); }
}
```

```errors
if (empty) { return; }
             ^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Test the value itself. At the end of a branch, a possible reservation still needs a decision if any path could have left one there. In this version only the path with no reservation returns immediately.

```ts {file="optional.ts" call="[submit(true), submit(false)]" gives='["booked", "absent"]'}
import { finish } from "lang:classes";

class Reservation {
    @finish book(this: owned<Reservation>): void {}
}

function complete(hold: owned<Reservation | null>): string {
    if (hold === null) { return "absent"; }
    move(hold).book();
    return "booked";
}

export function submit(ready: boolean): string {
    if (ready) {
        return complete(new Reservation());
    }
    return complete(null);
}
```

Storage must leave a way to finish the value. For example, `Rc` releases its contents automatically, so it cannot own a reservation. A class that owns one can pass the duty on through its own finish methods. Each such method must finish that field or hand it on before anything can throw. See [fields and containers that must be finished](finish-storage.md).

## Cancel when a check fails

The store reserves stock before it verifies the shipping address. A cancellation restores the stock. A successful shipment keeps it deducted. Keep `ship` outside the `try` because an error during shipping would come after the decision.

```ts {file="shipping.ts" call='[stockAfter("Hill Road"), stockAfter("")]' gives="[7, 10]"}
import { finish } from "lang:classes";

class Order {
    stock: mut<int32>;
    quantity: int32;

    constructor(stock: mut<int32>, quantity: int32) {
        stock -= quantity;
        this.stock = stock;
        this.quantity = quantity;
    }

    @finish
    ship(this: owned<Order>): void {}

    @finish
    cancel(this: owned<Order>): void {
        this.stock += this.quantity;
    }
}

function verify(address: string): void {
    if (address === "") {
        throw new Error("Missing address");
    }
}

export function stockAfter(address: string): int32 {
    let stock = 10;
    const order = new Order(stock, 3);
    try {
        verify(address);
    } catch {
        move(order).cancel();
        return stock;
    }
    move(order).ship();
    return stock;
}
```

Both paths finish exactly one order. The caller sees the stock after the chosen operation has changed it.
