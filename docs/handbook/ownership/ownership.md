# Owning, reading and changing

Every value in Tsonic has one owner. The owner is a variable, a field, or a function that was given the value. When the owner goes away, the value is cleaned up.

Other code can use the value without owning it. The type of a parameter says which kind of use a function needs.

| Parameter | The function can | The caller |
| --- | --- | --- |
| `x: T` | read it | keeps it |
| `x: mut<T>` | read and change it | keeps it and sees the changes |
| `x: owned<T>` | own the value | gives a new value, a copy or a value moved from its place |

The examples on this page use this class.

```ts compiles
class Account {
    balance: int64;
    constructor(balance: int64) { this.balance = balance; }
}

export function open(): Account { return new Account(0); }
```

## Reading

A plain parameter lets a function read. Here the caller lends its `Account` because the class does not allow a copy. The function cannot change the account or take it away. See [when a plain input gets a copy](#inside-one-statement).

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

`owned<T>` takes the value. To give up the account, the caller writes `move`.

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

Without `move` the compiler refuses this call. For a type that is copied implicitly, the caller can instead pass a copy just by writing the name.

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
      ^ BODY04 expected ImplicitlyCopyable found Account This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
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

### Putting a new value in its place

A method that only changes its object cannot move a field away, because the object stays and needs a value there. `replace(place, value)` puts a new value into the place and gives back the old one.

```ts run example() = 21
class Writer {
    private lines: string[];

    constructor() { this.lines = []; }

    add(this: mut<this>, line: string): void { this.lines.add(copy(line)); }

    take(this: mut<this>): string[] { return replace(this.lines, []); }
}

export function example(): uint32 {
    let writer = new Writer();
    writer.add("a");
    writer.add("b");
    const first = writer.take();
    writer.add("c");
    return first.count * 10 + writer.take().count;
}
```

The place is any place that can be changed: a variable, a field, an element or the entry of a map. It is found before the value is worked out. If the value fails, the place keeps what it has.

## Giving a result back

A result that the caller owns follows the same rules as an `owned<T>` parameter. A local variable can give a copy if its type allows one. To give its value away, write `move`.

```ts fails BODY04
export function evens(limit: int32): int32[] {
    let list: int32[] = [];
    for (let i = 0; i < limit; i += 2) list.add(i);
    return list;
}
```

```errors
return list;
       ^ BODY04 expected ImplicitlyCopyable found int32[] This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

```ts run example() = 3
function evens(limit: int32): int32[] {
    let list: int32[] = [];
    for (let i = 0; i < limit; i += 2) list.add(i);
    return move(list);
}

export function example(): uint32 { return evens(5).count; }
```

There is no exception for `return`. Wherever a variable loses its value, `move` stands there. The code behind it can still run: a `finally` block runs after the `return`, and it finds the variable empty.

Only a whole variable or a part that [can be moved](partial.md) can be given back in this way. A method cannot move a field out of an object that it only reads. It [lends the place](places.md) with `borrow<T>`, or makes a new value.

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
           ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away.
```

### Inside one statement

A method that changes its object can have inputs that read this object. The inputs are worked out first, and then the call changes it.

```ts run example() = 2
function count(words: mut<Map<string, int32>>, word: string): void {
    words.set(word, (words.get(word) ?? 0) + 1);
}

export function example(): int32 {
    let words = new Map<string, int32>();
    count(words, "one");
    count(words, "one");
    return words["one"];
}
```

The same goes for `list.remove(list.count - 1)`, `list.add(list[0])` and `total += total`.

A plain parameter gets a copy if its type is [copied implicitly](copying.md#implicit-copies), such as a number or a text. The copy is made when the argument has its turn, so it does not see what happens afterwards.

```ts run example() = 6
class Pair {
    a: int32;
    b: int32;
    constructor(a: int32, b: int32) { this.a = a; this.b = b; }
    add(this: mut<this>, n: int32): void { this.a += n; this.b += n; }
}

export function example(): int32 {
    let pair = new Pair(1, 2);
    pair.add(pair.a);         // a = 2, b = 3
    pair.add(pair.a);         // a = 4, b = 5
    return pair.b + 1;
}
```

There is no copy if the result depends on the parameter, as in `pick(a: int32, b: int32): borrow<int32, a | b>`. The caller lends its own value then, because the result refers to it. See [Origins](origins.md).

An input cannot change the object, move it, or give the call a borrow of it. An object that is not copied implicitly is a borrow: `both(pair, pair)` is refused if one of the parameters is `mut<Pair>`.

```ts fails ACCESS03
export function example(list: mut<int32[]>): void {
    list.add(list.pop() ?? 0);
}
```

```errors
list.add(list.pop() ?? 0);
         ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away. Get this value in a statement before, and put it into a const.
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

- A parameter without `mut` or `owned` gives read access. To keep a value of your own, you need a copy.
- A `mut` parameter must hold a complete value when the function ends, including when it throws.
- Two arguments of one call cannot change overlapping places.
- The type of a `mut` argument must match exactly. An `int32` variable cannot be passed as `mut<int32 | null>`, because the function could store `null` in it.
- A function cannot return access to its own local variables. See [Returning a place](places.md).
