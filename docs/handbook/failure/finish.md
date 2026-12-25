# Values that must be finished

A transaction ends with a commit or a rollback, and only the program knows which. Doing one of them by default would hide a mistake. With `@finish`, the compiler checks that the choice is made.

```ts run [example(true), example(false)] = [1, 2]
class Store {
    result: int32;
    constructor() { this.result = 0; }
}

class Transaction {
    store: mut<Store>;
    constructor(store: mut<Store>) { this.store = store; }

    @finish commit(this: owned<Transaction>): void { this.store.result = 1; }
    @finish rollback(this: owned<Transaction>): void { this.store.result = 2; }
}

function save(store: mut<Store>, accept: boolean): void {
    const tx = new Transaction(store);
    if (accept) move(tx).commit();
    else move(tx).rollback();
}

export function example(accept: boolean): int32 {
    let store = new Store();
    save(store, accept);
    return store.result;
}
```

A path that forgets it is an error.

```ts fails FINISH02
class Transaction {
    readonly amount: int32;
    constructor(amount: int32) { this.amount = amount; }

    @finish commit(this: owned<Transaction>): void {}
    @finish rollback(this: owned<Transaction>): void {}
}

// ---
export function save(amount: int32, accept: boolean): void {
    const tx = new Transaction(amount);
    if (accept) move(tx).commit();
}
```

```errors
}
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

## Errors count as paths

If something between the start and the end can throw, the transaction would be left open. The compiler reports that too.

```ts fails FINISH02
class Transaction {
    readonly amount: int32;
    constructor(amount: int32) { this.amount = amount; }

    @finish commit(this: owned<Transaction>): void {}
    @finish rollback(this: owned<Transaction>): void {}
}

function check(amount: int32): void {
    if (amount < 0) throw new Error("negative amount");
}

// ---
export function save(amount: int32): void {
    const tx = new Transaction(amount);
    check(amount);            // can throw
    move(tx).commit();
}
```

```errors
check(amount);            // can throw
^ FINISH02 A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.
```

Check first and open the transaction afterwards, or catch the error and roll back.

```ts run [example(5), example(-5)] = ["saved", "rolled back"]
class Transaction {
    readonly amount: int32;
    constructor(amount: int32) { this.amount = amount; }

    @finish commit(this: owned<Transaction>): void {}
    @finish rollback(this: owned<Transaction>): void {}
}

function check(amount: int32): void {
    if (amount < 0) throw new Error("negative amount");
}

// ---
export function example(amount: int32): string {
    const tx = new Transaction(amount);
    try {
        check(amount);
    } catch (error) {
        move(tx).rollback();
        return "rolled back";
    }
    move(tx).commit();
    return "saved";
}
```

## Handing it on

A function that takes `owned<Transaction>` takes over the duty. A function that returns one passes it to the caller. An ordinary method with `this: owned<Transaction>` must call a `@finish` method or hand the duty on, for example by returning `move(this)`.

The duty goes with the value. A class with a field of this type must be finished too, and so it needs `@finish` methods of its own. A type that could never be finished cannot be made.

## Rules for the methods

- They take `this: owned<…>`, no other parameters, and return `void`.
- A class can have several of them. It cannot also have `@drop`.
- Inside, a field that must be finished itself has to be taken out and finished. The other fields are cleaned up at the end of the method. If one of them is moved out, a new value has to be put in.
- They may throw. The object counts as finished from the start of the method.
- They cannot use `await`.

## Restrictions

- A `Shared`, a `Mutex` or a closure cannot take ownership of such a value. A task can give one as its result. The caller must take over the duty or hand it on. Dropping that task is an error.
- Generic code treats every `T` as if it could be such a value. See [Generics](../types/generics.md).
