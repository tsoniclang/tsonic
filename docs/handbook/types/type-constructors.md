# Higher-kinded types

`int32` is a type. `Box` alone is not: it needs an argument to become one. In Tsonic, a type parameter can stand for something like `Box`.

```ts run example(9) = 9
class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

type Twice<F extends typefn<1>, T> = F<F<T>>;

export function example(n: int32): int32 {
    const nested: Twice<Box, int32> = new Box<Box<int32>>(new Box<int32>(n));
    return nested.item.item;
}
```

`F extends typefn<1>` says that `F` takes one type and gives a type. `Twice<Box, int32>` is `Box<Box<int32>>`. TypeScript has no way to write this: there, `F<T>` is an error if `F` is a parameter.

## A use

A record often exists in several forms: complete, or with some parts missing, or with a remark on each part. Without type functions these are separate classes that have to be kept alike. With one, the form is a parameter.

```ts run [example(), done()] = [80, true]
type Whole<T> = T;
type Partly<T> = T | null;

class Server<F extends typefn<1>> {
    readonly port: origins<F<int32>, port>;
    readonly secure: origins<F<boolean>, secure>;
    constructor(port: owned<F<int32>>, secure: owned<F<boolean>>) {
        this.port = move(port);
        this.secure = move(secure);
    }
}

function complete(given: Server<Partly>): Server<Whole> {
    return new Server<Whole>(given.port ?? 80, given.secure ?? true);
}

export function example(): int32 {
    return complete(new Server<Partly>(null, false)).port;
}

export function done(): boolean { return complete(new Server<Partly>(null, null)).secure; }
```

If `Server` gets a new field, every form gets it, and `complete` no longer compiles until it handles the field.

## Which types fit

The number in `typefn<N>` is the number of type arguments. A generic class or alias with that many parameters fits.

An alias can fill some arguments and leave the others open.

```ts run example() = "x"
class Pair<A, B> {
    readonly first: origins<A, first>;
    readonly second: origins<B, second>;
    constructor(first: owned<A>, second: owned<B>) { this.first = move(first); this.second = move(second); }
}

type Twice<F extends typefn<1>, T> = F<F<T>>;

// ---
type Named<T> = Pair<string, T>;

export function example(): string {
    const value: Twice<Named, int32> = new Pair<string, Pair<string, int32>>("x", new Pair<string, int32>("y", 1));
    return value.first;
}
```

`Pair` itself takes two arguments, so it cannot be used for `typefn<1>`.

```ts fails KIND02
class Pair<A, B> {
    readonly first: origins<A, first>;
    readonly second: origins<B, second>;
    constructor(first: owned<A>, second: owned<B>) { this.first = move(first); this.second = move(second); }
}

type Twice<F extends typefn<1>, T> = F<F<T>>;

// ---
export function example(value: Twice<Pair, int32>): void {}
```

```errors
export function example(value: Twice<Pair, int32>): void {}
                                     ^ KIND02 expected 1 found 2 The type constructor does not match the required kind or arity.
```

## Functions for some types only

A class can have a bound on its parameter. `Sorted<T extends Ordered>` does not fit `typefn<1>`, because `F` could be applied to a type without an order. Write the bound for each argument in brackets instead of the number:

```ts run example() = 7
interface Ordered { rank(): int32; }

class Card implements Ordered {
    readonly value: int32;
    constructor(value: int32) { this.value = value; }
    rank(): int32 { return this.value; }
}

class Sorted<T extends Ordered> {
    readonly first: T;
    constructor(first: owned<T>) { this.first = move(first); }
}

type OfCards<F extends typefn<[Ordered]>> = F<Card>;

export function example(): int32 {
    const cards: OfCards<Sorted> = new Sorted<Card>(new Card(7));
    return cards.first.rank();
}
```

- An entry is written like the bound of a type parameter: interfaces, record types and capabilities with `&`, or a union of numeric types, as in `typefn<[int32 | float64]>`. `_` is an argument without a bound: `typefn<[Ordered, _]>`. At least one entry needs a bound. For a single unbounded argument write `typefn<1>`.
- An entry cannot name a type parameter or `this`.
- `F<X>` needs an `X` that fulfils the entry. This is checked where `F<X>` is written.
- A class or an alias fits if its own bounds ask for nothing more than the entries say. One without bounds always fits.

```ts fails KIND02
interface Ordered { rank(): int32; }

class Sorted<T extends Ordered> {
    readonly first: T;
    constructor(first: owned<T>) { this.first = move(first); }
}

type OfNumbers<F extends typefn<[int32 | float64]>> = F<int32>;

// ---
export function example(value: OfNumbers<Sorted>): void {}
```

```errors
export function example(value: OfNumbers<Sorted>): void {}
                                         ^ KIND02 The type constructor does not match the required kind or arity. It does not take every type that can be given to it here. Its bound asks for more.
```

## In functions

A function can work with any container that a caller describes. The operations on the container are passed as functions, or as an object with an interface.

```ts run example() = 6
class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

function sum<F extends typefn<1>>(a: F<int32>, b: F<int32>, read: (from: F<int32>) => int32): int32 {
    return read(a) + read(b);
}

export function example(): int32 {
    return sum<Box>(new Box<int32>(2), new Box<int32>(4), box => box.item);
}
```

## Restrictions

- The arguments of `F` are ordinary types. `F` cannot itself take a type function.
- All arguments of `F` are given at once.
- For `typefn<1>`, `F` has to accept every type. A class with a bound needs an [entry with it](#functions-for-some-types-only).
- The compiler does not guess `F` from an argument of type `F<T>`, unless it is clear from another argument. Write it.
