# Type patterns

`is<P>(value)` takes a pattern. `_` in it stands for any type argument.

```ts run [example(0), example(1), example(2)] = ["int32", "other box", "nothing"]
class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

function name(value: Box<int32> | Box<string> | Box<boolean> | null): string {
    if (is<Box<int32>>(value)) return "int32";
    if (is<Box<_>>(value)) return "other box";
    return "nothing";
}

export function example(n: int32): string {
    if (n === 0) return name(new Box<int32>(1));
    if (n === 1) return name(new Box<string>("x"));
    return name(null);
}
```

After `is<Box<_>>` the value can still be a `Box<string>` or a `Box<boolean>`. It has to be tested again before its item can be used.

A pattern can go deeper, and can list alternatives.

```ts run [a(), b(), c()] = [2, 1, 3]
class Pair<A, B> {
    readonly first: origins<A, first>;
    readonly second: origins<B, second>;
    constructor(first: owned<A>, second: owned<B>) { this.first = move(first); this.second = move(second); }
}

// ---
type Entry = Pair<int32, string> | Pair<int32, boolean> | Pair<string, boolean> | null;

function group(entry: Entry): int32 {
    if (is<Pair<int32, string> | null>(entry)) return 1;
    if (is<Pair<int32, _>>(entry)) return 2;
    return 3;
}

export function a(): int32 { return group(new Pair<int32, boolean>(1, true)); }
export function b(): int32 { return group(null); }
export function c(): int32 { return group(new Pair<string, boolean>("x", true)); }
```

## The test is on the type

A pattern looks at the declared types and never at the data. `Box<int32 | string>` and `Box<int32>` are different types, even if both hold an `int32`. An empty list of one type is not a list of another.

The question is answered with the member the value was stored as.

## In generic functions

A pattern can use a type parameter. The members that belong to it are then known only when the function is used, but the code is checked once for all uses.

```ts run [first(true), second(42)] = [0, 42]
function project<T>(value: T | int32): int32 {
    if (is<T>(value)) return 0;
    return value;             // only int32 is left
}

export function first(x: boolean): int32 { return project<boolean>(x); }
export function second(n: int32): int32 { return project<string>(n); }
```

## Restrictions

- `_` replaces a whole type argument. It has no name, and the type it matched cannot be used further.
- `_` alone is not a pattern: `is<_>(x)` would always be true.
- A pattern does not follow interfaces. To ask an object of an unknown class what it can do, put a method in the interface.
- While the program runs, a pattern cannot turn a type into a value. In the compiler, [`ast<T>()`](../compile-time/ast.md) gives the structure of a type.
