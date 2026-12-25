# Closures

An arrow function can use the variables around it. It is then an object that holds what it uses, and the rules of ownership apply to it.

```ts run example() = 12
function twice(change: (n: int32) => int32, start: int32): int32 {
    return change(change(start));
}

export function example(): int32 {
    const step = 5;
    return twice(n => n + step, 2);
}
```

## What it holds

The compiler looks at the places the function uses. If it only changes `p.n`, you can still change `p.m`. An element with a known index can also be a separate place.

- A place that is only read is borrowed for reading.
- A place that is changed is borrowed for changing.

Nothing is copied.

```ts run example() = 6
function each(limit: int32, visit: mut<(n: int32) => void>): void {
    for (let i = 1; i <= limit; i += 1) visit(i);
}

export function example(): int32 {
    let sum = 0;
    let add = (n: int32): void => { sum += n; };
    each(3, add);
    return sum;
}
```

`visit` has the type `mut<…>` because calling it changes something. A parameter of a plain function type accepts only functions that change nothing.

```ts fails ARROW02
function each(limit: int32, visit: (n: int32) => void): void {
    for (let i = 1; i <= limit; i += 1) visit(i);
}

// ---
export function example(): int32 {
    let sum = 0;
    each(3, (n: int32): void => { sum += n; });
    return sum;
}
```

```errors
each(3, (n: int32): void => { sum += n; });
        ^ ARROW02 The captured value cannot be used with this closure lifetime or access.
```

While `add` is in use, `sum` belongs to it. Other code cannot read or change `sum` until the last call of `add`.

## Taking the variables along

A function that is returned or stored cannot borrow from variables that end. `move(() => …)` gives the variables to the closure.

```ts run example() = 42
function counter(start: int32): () => int32 {
    return move(() => start + 1);
}

export function example(): int32 {
    const next = counter(41);
    return next();
}
```

With two inputs the signature leaves a choice. The caller cannot tell which input the returned function might borrow.

```ts fails ORIGIN01
export function makeRule(rate: int32, low: int32): (n: int32) => int32 {
    return move((n: int32): int32 => n * rate + low);
}
```

```errors
export function makeRule(rate: int32, low: int32): (n: int32) => int32 {
                                                   ^ ORIGIN01 It has to be clear from which input something borrowed comes. It can come from more than one input. Write origins<T, a | b>, or borrow<T, a> and mut<T, a>, with the names of the inputs that it comes from. If it keeps the value, take the input as owned<T>.
```

Here the function keeps both numbers. Take both by value.

```ts run example() = 17
function makeRule(rate: owned<int32>, low: owned<int32>): (n: int32) => int32 {
    return move((n: int32): int32 => n * rate + low);
}

export function example(): int32 {
    const rule = makeRule(3, 2);
    return rule(5);
}
```

```ts fails ORIGIN02
export function counter(start: owned<int32>): () => int32 {
    return () => start + 1;
}
```

```errors
return () => start + 1;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

A captured place of an implicitly copyable type is copied, and you can go on using it. Other places are moved. Moving a field leaves a [hole](partial.md). To keep the value, make a copy first and let the function use the copy.

```ts run example() = 15
export function example(): int32 {
    let n: int32 = 1;
    const before = move(() => n);
    n = 5;
    return before() * 10 + n;
}
```

```ts fails LOCAL01
export function example(): uint32 {
    const rows: int32[] = [1, 2];
    const count = move(() => rows.count);
    return rows.count + count();
}
```

```errors
return rows.count + count();
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

The closure owns these values and cleans them up when it ends.

## Returning a function that borrows

If the result depends on a parameter, that is part of the function's type. With one parameter it is filled in.

```ts run example() = 8
class Pixel {
    red: int32;
    constructor(red: int32) { this.red = red; }
}

function reader(pixel: Pixel): () => int32 {
    return () => pixel.red;
}

export function example(): int32 {
    const pixel = new Pixel(8);
    const read = reader(pixel);
    return read();
}
```

`pixel` cannot be changed while `read` is in use. A text is lent in the same way, because the result depends on it. If the function should not depend on it, use `move(() => …)`, which copies the text.

```ts run example() = "Hello, Mira"
function greeter(greeting: string): (name: string) => string {
    return move((name: string): string => `${greeting}, ${name}`);
}

export function example(): string {
    const greet = greeter("Hello");
    return greet("Mira");
}
```

If it can depend on several parameters, write `origins<() => int32, a | b>`. See [Origins](origins.md).

## Calling again

A function value can be called any number of times. If it moves a value out of a capture it owns, it has to put a value back on every way out, even after an error. Otherwise the next call would find nothing there.

```ts fails ARROW02
class Letter {
    page: int32;
    constructor(page: int32) { this.page = page; }
}

function send(letter: owned<Letter>): void {}

export function example(): void {
    const letter = new Letter(1);
    const post = move((): void => { send(move(letter)); });
}
```

```errors
const post = move((): void => { send(move(letter)); });
             ^ ARROW02 The captured value cannot be used with this closure lifetime or access.
```

## Storing a function

A method can store a function that it is given. The function then lives as long as the object, so it cannot hold a borrow. The caller gives one that owns what it needs, or that needs nothing. The same is true of a value with an interface as its type.

```ts run example() = 5
class Events {
    private all: (() => int32)[];
    constructor() { this.all = []; }
    on(this: mut<this>, listener: owned<() => int32>): void { this.all.add(move(listener)); }
    first(): int32 { return this.all[0](); }
}

export function example(): int32 {
    const amount: int32 = 5;
    let events = new Events();
    events.on(move((): int32 => amount));    // the function has its own copy of `amount`
    return events.first();
}
```

```ts fails ORIGIN02
class Events {
    private all: (() => int32)[];
    constructor() { this.all = []; }
    on(this: mut<this>, listener: owned<() => int32>): void { this.all.add(move(listener)); }
}

// ---
export function example(amount: int32): void {
    let events = new Events();
    events.on(() => amount);
}
```

```errors
events.on(() => amount);
          ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

## Restrictions

- There are no closures that can be called only once.
- `===` does not compare functions.
- A closure cannot take ownership of a value that must be finished, because it could drop the value. It can borrow the value while its owner keeps it alive.
- `this` in an arrow function is the `this` around it, as in JavaScript.
