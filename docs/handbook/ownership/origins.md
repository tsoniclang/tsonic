# Origins

When a function returns a place, the caller has to know what it belongs to. This is its origin. With one possible parameter, the compiler fills it in. With several, you write it.

```ts fails ORIGIN01
class Camera {
    online: boolean;
    constructor(online: boolean) { this.online = online; }
}

export function choose(a: Camera, b: Camera): borrow<Camera> {
    return a.online ? a : b;
}
```

```errors
export function choose(a: Camera, b: Camera): borrow<Camera> {
                                              ^ ORIGIN01 It has to be clear from which input something borrowed comes. It can come from more than one input. Write origins<T, a | b>, or borrow<T, a> and mut<T, a>, with the names of the inputs that it comes from.
```

```ts run example() = true
class Camera {
    online: boolean;
    constructor(online: boolean) { this.online = online; }
}

function choose(a: Camera, b: Camera): borrow<Camera, a | b> {
    return a.online ? a : b;
}

export function example(): boolean {
    const front = new Camera(false);
    const back = new Camera(true);
    return choose(front, back).online;
}
```

`borrow<Camera, a | b>` means: a camera to read, which is `a` or `b`. The names are those of the parameters.

The same is asked of a field that borrows, if the constructor has several inputs, and of the type of a function. A string, a number or a boolean that is only read counts only if there is no other input.

```ts run example() = 7
class Grid {
    private cells: int32[];
    constructor() { this.cells = [5, 7]; }

    cell(index: uint32): borrow<int32> { return this.cells[index]; }
}

export function example(): int32 { return new Grid().cell(1); }
```

A function that returns an interface value or a function and only reads a text counts as holding that text. Take it as `owned<string>` if it does not.

```ts run example() = "square"
interface Shape { name(): string; }

class Square implements Shape {
    name(): string { return "square"; }
}

function make(kind: owned<string>): Shape {
    if (kind === "square") return new Square();
    throw new Error(`There is no shape ${kind}.`);
}

export function example(): string {
    const kind = "square";
    return make(kind).name();
}
```

## Why it is written down

The origin is a promise to the caller. After the call, both cameras count as in use for as long as the result is used, because either could be the result.

```ts fails LOAN02
class Camera {
    online: boolean;
    constructor(online: boolean) { this.online = online; }
}

function choose(a: mut<Camera>, b: mut<Camera>): mut<Camera, a | b> {
    return a.online ? a : b;
}

// ---
export function example(): void {
    let front = new Camera(false);
    let back = new Camera(true);
    let chosen: mut<Camera> = choose(front, back);
    front.online = false;
    chosen.online = true;
}
```

```errors
chosen.online = true;
^ LOAN02 This access conflicts with a loan that is still live.
```

The caller relies on the written origins of `choose`. The compiler checks that the body keeps this promise.

A narrower promise allows the caller more. Here only `list` is in use afterwards.

```ts run example() = 2
class Row {
    first: int32;
    second: int32;
    constructor(first: int32, second: int32) { this.first = first; this.second = second; }
}

function find(row: mut<Row>, wanted: int32): mut<int32, row> {
    return row.first === wanted ? row.first : row.second;
}

export function example(): int32 {
    let row = new Row(1, 7);
    let wanted = 7;
    let found: mut<int32> = find(row, wanted);
    wanted = 0;               // allowed: found does not depend on it
    found = 2;
    return row.second;
}
```

The body has to keep the promise.

```ts fails ORIGIN02
export function find(row: mut<int32>, other: mut<int32>): mut<int32, row> {
    return other;
}
```

```errors
return other;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

## Methods

In a method, `this` is one of the parameters. If it is the only one that can be borrowed from, nothing has to be written.

```ts run example() = 4
class Names {
    private first: int32;
    constructor(first: int32) { this.first = first; }

    get(): borrow<int32> { return this.first; }
    getOr(fallback: int32): borrow<int32, this | fallback> { return this.first === 0 ? fallback : this.first; }
}

export function example(): int32 {
    return new Names(0).getOr(new Names(4).get());
}
```

## Values that contain borrows

`origins<T, x>` is for a result that is a value of its own but [holds a borrow](views.md) inside.

```ts run example() = 3
class Reader {
    readonly source: borrow<int32, source>;
    constructor(source: int32) { this.source = source; }
}

function reader(a: int32, b: int32): origins<Reader, a> { return new Reader(a); }

export function example(): int32 {
    const three = 3;
    return reader(three, 5).source;
}
```

It also appears with a generic result, because a `T` can be such a type.

```ts run example() = 8
function pick<T extends ImplicitlyCopyable>(a: T, b: T, second: boolean): origins<T, a | b> {
    return second ? b : a;
}

export function example(): int32 { return pick(4, 8, true); }
```

## Nothing at run time

Origins are checked by the compiler and do not exist in the output.

## Restrictions

- An origin is the name of a parameter or `this`, or several joined with `|`. It cannot be a field, such as `row.first`.
- A result cannot refer to the storage of an `owned<T>` parameter itself. If the parameter is a [view](views.md), the result can refer to a place borrowed by the view.
- A `mut<T>` result needs access for changing the place. The function can get this from a `mut` parameter or from a `mut` field of a view that it owns.

```ts run example() = 4
class View {
    n: mut<int32>;
    constructor(n: mut<int32>) { this.n = n; }
}

function cell(v: owned<View>): mut<int32, v> { return v.n; }

export function example(): int32 {
    let i = 3;
    const view = new View(i);
    let place: mut<int32> = cell(move(view));
    place = 4;
    return i;
}
```
