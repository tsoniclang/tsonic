---
title: "Protecting a value with a mutex"
description: "Let one part of the program inspect and change a value at a time. A scoped guard releases the lock when the block ends."
spec: ["lld/09-concurrency.md", "RESOURCES.md"]
---

## Hold a lock for a calculation

A mutex owns the value it protects. Write `using guard = balance.lock()` to wait for exclusive access. The guard is permission to work with that value. On JavaScript a [host with workers](threads.md) can use the same lock on more than one thread. Read and change it through `guard.value`.

```ts {file="balance.ts" call="deposit()" gives="45"}
export function deposit(): int32 {
    const balance = new Mutex<int32>(25);
    using guard = balance.lock();
    guard.value += 20;
    return guard.value;
}
```

The read, addition and write all happen while the guard holds the lock. After it releases the lock, the next holder sees these changes. With an [atomic cell](atomic.md) only the separate read and write would be indivisible.

## Give the guard a scope

Only a `using` declaration can take a lock. The guard has no type name you can write. An ordinary local variable cannot hold a guard.

```ts {file="balance.ts" refused="LOCK01"}
export function deposit(): void {
    const balance = new Mutex<int32>(25);
    const guard = balance.lock();
}
```

```errors
const guard = balance.lock();
              ^ LOCK01 Acquire and release this guard through its scoped using binding.
```

The guard lasts until its block ends, even if the last access happened earlier. A `return` or an error also releases the lock. Changes already made stay made.

```ts {file="ledger.ts" call="balance()" gives="45"}
function update(account: Mutex<int32>): void {
    using guard = account.lock();
    guard.value += 20;
    throw new Error("Receipt failed");
}

export function balance(): int32 {
    const account = new Mutex<int32>(25);
    try {
        update(account);
    } catch {
        using guard = account.lock();
        return guard.value;
    }
    return 0;
}
```

A guard cannot be moved, passed to a function, captured by an arrow or held [across a wait](borrows.md). A borrow of the protected data cannot leave the block. Return a number by value as in `balance`.

```ts {file="escape.ts" refused="ORIGIN02"}
export function read(account: Mutex<int32>): borrow<int32> {
    using guard = account.lock();
    return guard.value;
}
```

```errors
return guard.value;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

## Keep the same guard

The `using` binding identifies the lock to release on exit. A second assignment would make that choice ambiguous.

```ts {file="second.ts" refused="LOCK01"}
export function change(): void {
    const tea = new Mutex<int32>(3);
    const rice = new Mutex<int32>(5);
    using guard = tea.lock();
    guard = rice.lock();
}
```

```errors
guard = rice.lock();
^ LOCK01 Acquire and release this guard through its scoped using binding.
```

Use separate blocks. Each block releases its own lock.

```ts {file="stocks.ts" call="count()" gives="8"}
export function count(): int32 {
    const tea = new Mutex<int32>(3);
    const rice = new Mutex<int32>(5);
    let total = 0;
    {
        using guard = tea.lock();
        total += guard.value;
    }
    {
        using guard = rice.lock();
        total += guard.value;
    }
    return total;
}
```

## Avoid taking a lock twice

The compiler rejects a second lock when it can see the first one still in use.

```ts {file="ledger.ts" refused="LOCK02"}
export function ledger(): void {
    const balance = new Mutex<int32>(25);
    using first = balance.lock();
    using second = balance.lock();
}
```

```errors
using second = balance.lock();
^ LOCK02 The same mutex is already held in this scope.
```

When a helper or a callback hides the second attempt, the same thread gets an error immediately. Waiting for itself could never succeed. A different thread would wait. If a program needs more than one lock, take them in a consistent order to avoid two threads waiting for each other.

```ts {file="read.ts" call="nested()" throws="The lock is already held"}
function read(balance: Mutex<int32>): int32 {
    using guard = balance.lock();
    return guard.value;
}

export function nested(): int32 {
    const balance = new Mutex<int32>(25);
    using guard = balance.lock();
    const check = (): int32 => read(balance);
    return check();
}
```

## Keep the check and change together

The mutex below owns a box office. The helper reads the seat count, decides and deducts seats while holding one lock. Both a successful booking and a refusal release the guard before the caller returns to the queue.

```ts {file="box-office.ts" call="remaining()" gives="2"}
class Office {
    seats: int32;
    constructor(seats: int32) { this.seats = seats; }
}

function book(office: Mutex<Office>, count: int32): boolean {
    using ticket = office.lock();
    if (count <= 0 || count > ticket.value.seats) {
        return false;
    }
    ticket.value.seats -= count;
    return true;
}

function available(office: Mutex<Office>): int32 {
    using ticket = office.lock();
    return ticket.value.seats;
}

export function remaining(): int32 {
    const office = new Mutex<Office>(new Office(8));
    const requests = [5, 4, 1];
    for (const count of requests) {
        book(office, count);
    }
    return available(office);
}
```

The mutex requires a value it can keep and release on its own. A borrow from a caller or a value that [must be finished](../errors/finish.md) would break that promise. To give several owners access, share the mutex with [`Shared`](shared.md).
