# Atomic and Mutex

Both let several owners change something. They are used inside a [`Shared`](shared.md).

## Atomic

`Atomic<T>` holds one integer or boolean.

```ts run example() = 2
import { Atomic, Shared } from "tsonic/resources";

function finish(count: Shared<Atomic<int32>>): void {
    count.value.store(count.value.load() + 1);
}

export function example(): int32 {
    const count = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const other = copy(count);
    finish(count);
    finish(other);
    return count.value.load();
}
```

`load()` reads and `store(x)` writes. Each of them is a single step that other threads cannot see half done. `load` followed by `store` is two steps, so another thread can come in between. When that matters, use a `Mutex`.

A `const` holds the `Atomic` in this example and it can still be changed. This is the exception that these two types exist for.

## Mutex

`Mutex<T>` owns a value and lets one user at a time have it.

```ts compiles worker
import { Mutex } from "tsonic/resources";

class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

export function open(balance: int64): Mutex<Account> {
    return new Mutex<Account>(new Account(balance));
}

export function pay(account: Mutex<Account>, amount: int64): boolean {
    using guard = account.lock();
    if (guard.value.balance < amount) return false;
    guard.value.balance -= amount;
    return true;
}
```

`lock()` waits until nobody else has the value. The result is a guard, and `guard.value` is the value. `using` ends the guard at the end of the block, also after a `return` or an error. The value cannot be reached in another way, so it is not possible to forget the lock.

```ts fails LOCK01
import { Mutex } from "tsonic/resources";

export function example(total: Mutex<int32>): void {
    const guard = total.lock();
}
```

```errors
const guard = total.lock();
              ^ LOCK01 Acquire and release this guard through its scoped using binding.
```

A place in the value cannot leave the block.

```ts fails ORIGIN02
import { Mutex } from "tsonic/resources";

export function escape(total: Mutex<int32>): borrow<int32> {
    using guard = total.lock();
    return guard.value;
}
```

```errors
return guard.value;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

## Deadlocks

- Locking a `Mutex` that the same function already holds is an error of the compiler where it can be seen, and throws otherwise.
- A lock cannot be held [across an `await`](async.md).
- Two threads that lock two mutexes in a different order can still wait for each other forever. Always lock in the same order.

## Restrictions

- `Atomic<T>` works for integers and booleans. Floats are refused.
- A `Mutex` cannot be moved while it is locked.
- With the JavaScript target, a `Mutex` works in worker threads, in output made with `--worker`. Its value must have a fixed size: numbers, booleans, `null`, and classes, unions and fixed arrays made of these.
