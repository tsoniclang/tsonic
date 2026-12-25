# Overloads

Several functions can have the same name if their parameters differ. Each one has its own body.

```ts run [one(), two(), three()] = [1, 2, 3]
function width(text: string): int32 { return 1; }
function width(n: int32): int32 { return 2; }
function width(n: int32, digits: int32): int32 { return 3; }

export function one(): int32 { return width("x"); }
export function two(): int32 { return width(10); }
export function three(): int32 { return width(10, 4); }
```

In TypeScript, overloads are several signatures for one body, which has to find out what it was given. Here they are separate functions, and the compiler picks one at each call.

Methods, static functions, [constructors](../basics/classes.md#several-constructors) and [operators](operators.md) can be overloaded in the same way.

## How one is picked

1. Functions with a wrong number of arguments are left out.
2. Functions whose parameters do not accept the arguments are left out.
3. Of the rest, a parameter with exactly the type of the argument is better than a union or an interface that also accepts it.
4. For an arrow function, prefer the parameter that leaves out fewer inputs. For an array literal, compare its elements and prefer a fixed array over a list or a slice. The list and the slice tie.
5. One function has to be at least as good as every other for each argument, and better for one of them. Otherwise the call is an error.

A function with an [input for any number of arguments](../basics/functions.md#any-number-of-arguments) is looked at only if no other one fits.

```ts run [exact(), other()] = ["int32", "maybe"]
function name(n: int32): string { return "int32"; }
function name(n: int32 | null): string { return "maybe"; }

export function exact(): string { return name(int32(1)); }
export function other(): string { return name(null); }
```

The order in which the functions are written makes no difference. Neither does the expected result.

## A number in the source

A bare `10` prefers an `int32` parameter. If only one parameter accepts it, that one wins, even if it is an `int16`. With two equally good choices you must give the number a type.

```ts fails CALL04
function store(n: int16): void {}
function store(n: uint16): void {}

export function example(): void {
    store(10);
}
```

```errors
store(10);
^ CALL04 No single overload is a better match than all the others.
```

`store(int16(10))` is clear.

## Tests count

The type after a test is used for the choice.

```ts run [describe(5), describe(null)] = ["number", "nothing"]
function say(n: int32): string { return "number"; }
function say(n: null): string { return "nothing"; }

export function describe(n: int32 | null): string {
    if (n === null) return say(n);
    return say(n);
}
```

There is one choice for each call in the source. In a loop, a call must have the same meaning in every round. If the choice would depend on itself, the compiler reports `LOOP02`.

## Generic functions

A function without type parameters is not better than one with them. If both fit exactly, the call is unclear.

```ts fails CALL04
function describe<T>(value: T): string { return "something"; }
function describe(value: int32): string { return "a number"; }

export function example(): string {
    return describe(int32(42));
}
```

```errors
return describe(int32(42));
       ^ CALL04 No single overload is a better match than all the others.
```

Inside a generic function the choice is made once, with what is known about `T` there. It is not made again for each type.

## Choice first, then rules

Moving, borrowing and access are checked after the choice. The compiler does not take another function because the best one is not allowed. A mistake with ownership stays a mistake instead of silently calling something else.

## Restrictions

- Two overloads must differ in their parameter types. A different result, `mut` or `owned` is not enough.
- All overloads of a function are in one module.
- Numbers are not converted to make a call fit.
