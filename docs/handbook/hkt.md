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
// ---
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
- `F` has to accept every type. A class with a bound, such as `Sorted<T extends Comparable>`, does not fit `typefn<1>`.
- The compiler does not guess `F` from an argument of type `F<T>`, unless it is clear from another argument. Write it.
