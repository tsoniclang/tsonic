# Owning, reading and changing

Every value in Tsonic has one owner. The owner is a variable, a field, or a function that was given the value. When the owner goes away, the value is cleaned up.

Other code can use the value without owning it. The type of a parameter says which kind of use a function needs.

| Parameter | The function can | The caller |
| --- | --- | --- |
| `x: T` | read it | keeps it |
| `x: mut<T>` | read and change it | keeps it and sees the changes |
| `x: owned<T>` | do anything with it | gives it up |

The examples on this page use this class.

```ts compiles
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

export function open(): Account { return new Account(0); }
```

## Reading

A plain parameter lets a function read. Nothing is copied. The function cannot change the value or keep it.

```ts run example() = 100n
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

// ---
function balanceOf(account: Account): int64 {
    return account.balance;
}

export function example(): int64 {
    const account = new Account(100);
    return balanceOf(account);
}
```

```ts fails FIELD06
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

// ---
export function clear(account: Account): void {
    account.balance = 0;
}
```

```errors
account.balance = 0;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

## Changing

With `mut<T>` the function works on the caller's value. The call looks like any other call.

```ts run example() = 150n
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

// ---
function deposit(account: mut<Account>, amount: int64): void {
    account.balance += amount;
}

export function example(): int64 {
    let account = new Account(100);
    deposit(account, 50);
    return account.balance;   // 150
}
```

The argument must be something that can be written to. A `const` cannot.

```ts fails ACCESS01
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

function deposit(account: mut<Account>, amount: int64): void {
    account.balance += amount;
}

// ---
export function example(): void {
    const account = new Account(100);
    deposit(account, 50);
}
```

```errors
deposit(account, 50);
        ^ ACCESS01 This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

`mut` works on any place that holds a value: a local variable, a field, or an element of a fixed array. The type can be a plain number.

```ts run example() = 6n
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

// ---
function double(n: mut<int64>): void { n = n * 2; }

export function example(): int64 {
    let account = new Account(3);
    double(account.balance);
    return account.balance;   // 6
}
```

## Taking

`owned<T>` takes the value. The caller writes `move` to show that it is giving the value up.

```ts run example() = 100n
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

// ---
function close(account: owned<Account>): int64 {
    return account.balance;
}                             // the account is cleaned up here

export function example(): int64 {
    const account = new Account(100);
    return close(move(account));
}
```

Leaving out `move` is an error, so you can see at the call that the value is gone.

```ts fails BODY04
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

function close(account: owned<Account>): void {}

// ---
export function example(): void {
    const account = new Account(100);
    close(account);
}
```

```errors
close(account);
      ^ BODY04 expected ImplicitlyCopyable found Nominal This use requires an implicit copy that the value does not support.
```

A value that has just been made has no name to give up, so it needs no `move`: `close(new Account(100))`.

After a move the variable is empty. Reading it is an error. A `let` variable can be given a new value and used again.

```ts run example() = 7n
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

function close(account: owned<Account>): void {}

// ---
export function example(): int64 {
    let account = new Account(100);
    close(move(account));
    account = new Account(7);
    return account.balance;   // 7
}
```

If a value is moved in one branch, it is treated as gone after the branches join.

```ts fails LOCAL01
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

function close(account: owned<Account>): void {}

// ---
export function example(done: boolean): int64 {
    const account = new Account(100);
    if (done) close(move(account));
    return account.balance;
}
```

```errors
return account.balance;
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

## One change at a time

While a function has `mut` access to a place, nothing else can use that place. Two fields of the same object are different places, so this is allowed.

```ts run example() = 2
class Pair {
    a: int32;
    b: int32;
    constructor(a: int32, b: int32) { this.a = a; this.b = b; }
}

function exchange(x: mut<int32>, y: mut<int32>): void {
    const old = x;
    x = y;
    y = old;
}

export function example(): int32 {
    let pair = new Pair(1, 2);
    exchange(pair.a, pair.b);
    return pair.a;            // 2
}
```

Passing `pair.a` twice, or `pair` together with `pair.a`, is not.

```ts fails ACCESS03
class Pair {
    a: int32;
    b: int32;
    constructor(a: int32, b: int32) { this.a = a; this.b = b; }
}

function both(whole: mut<Pair>, part: mut<int32>): void {}

// ---
export function example(): void {
    let pair = new Pair(1, 2);
    both(pair, pair.a);
}
```

```errors
both(pair, pair.a);
           ^ ACCESS03 Overlapping accesses require incompatible permissions.
```

## Methods

`this` follows the same rules. Without a declaration, a method can only read its object. `this: mut<Account>` lets it change the object. `this: owned<Account>` uses the object up.

```ts run example() = 150n
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }

    deposit(this: mut<Account>, amount: int64): void { this.balance += amount; }
    close(this: owned<Account>): int64 { return this.balance; }
}

export function example(): int64 {
    let account = new Account(100);
    account.deposit(50);
    return move(account).close();
}
```

## `const` and `let`

`const` stops a variable from being changed. It does not stop the value from being moved out. In the example under [Taking](#taking), `account` is a `const` and `close` still takes it.

## Restrictions

- A parameter without `mut` or `owned` can be read, and cannot be moved or stored.
- A `mut` parameter must hold a complete value when the function ends, including when it throws.
- Two arguments of one call cannot change overlapping places.
- The type of a `mut` argument must match exactly. An `int32` variable cannot be passed as `mut<int32 | null>`, because the function could store `null` in it.
- A function cannot return access to its own local variables. See Returning a place.
