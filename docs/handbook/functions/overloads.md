---
title: "Overloads"
description: "An overload gives a function another set of inputs. Each declaration has its own body and its own written result."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/06-closures.md", "LANGUAGE.md"]
---

## Choose a body by input type

A label can start with a name or a shelf number. The compiler uses the type at the call to select the body.

```ts {file="label.ts" call='labels()' gives='"tea / shelf 4"'}
function label(name: string): string {
    return name;
}

function label(shelf: int32): string {
    return `shelf ${shelf}`;
}

export function labels(): string {
    return label("tea") + " / " + label(4);
}
```

TypeScript often puts several signatures above one implementation. In Tsonic the bodies are separate. A call runs just one of them.

## Choose by argument count

Use an extra declaration to support a shorter call. A body can supply the extra input to another overload.

```ts {file="line.ts" call='total()' gives='375'}
function line(cents: int32): int32 {
    return line(cents, 1);
}

function line(cents: int32, units: int32): int32 {
    return cents * units;
}

export function total(): int32 {
    return line(125) + line(125, 2);
}
```

For an arbitrary number of inputs see [remaining arguments](rest.md). A fixed signature gets the first chance.

## Distinguish the inputs

The compiler checks the declarations even without calls. Here both take one string. A different result alone cannot distinguish them.

```ts {file="collision.ts" refused="BIND01"}
function read(code: string): string { return code; }
function read(code: string): int32 { return 0; }
```

```errors
function read(code: string): int32 { return 0; }
         ^ BIND01 This name is already declared in the same scope, or one assignment writes this place twice.
```

Give the operations separate names, or introduce a parameter with a different type. Changing just an input name, access mode, return origin, failure behavior or generic bound also leaves a duplicate.

## Pass an overloaded function through an arrow

An overloaded name alone cannot be used as a function value. This applies even when the requested function type would fit just one declaration.

```ts {file="overloaded.ts" refused="BODY05"}
function format(number: int32): string { return `No. ${number}`; }
function format(text: string): string { return text; }

export function ticket(): string {
    const print: (value: int32) => string = format;
    return print(7);
}
```

```errors
const print: (value: int32) => string = format;
                                        ^ BODY05 expected Callable This name cannot be a value here. Call the function, write new for a class, or name what the module contains.
```

Pass a function with one signature. Here the type of `print` gives `n` the type `int32`. The call inside the arrow then selects the number overload.

```ts {file="ticket.ts" call="ticket()" gives='"No. 7"'}
function format(number: int32): string { return `No. ${number}`; }
function format(text: string): string { return text; }

export function ticket(): string {
    const print: (value: int32) => string = n => format(n);
    return print(7);
}
```

## Call a generic function inside an arrow

A generic function also needs a call to determine its type arguments. Even with the type of `print` in view, the compiler refuses the bare name.

```ts {file="generic.ts" refused="BODY05"}
function repeat<T extends int32 | float64>(value: T): T {
    return value + value;
}

export function quantity(): int32 {
    const print: (units: int32) => int32 = repeat;
    return print(7);
}
```

```errors
const print: (units: int32) => int32 = repeat;
                                       ^ BODY05 expected Callable This name cannot be a value here. Call the function, write new for a class, or name what the module contains.
```

The arrow gives the compiler a call with a typed input. Here `T` becomes `int32`.

```ts {file="quantity.ts" call="quantity()" gives="14"}
function repeat<T extends int32 | float64>(value: T): T {
    return value + value;
}

export function quantity(): int32 {
    const print: (units: int32) => int32 = n => repeat(n);
    return print(7);
}
```

## Narrow the argument first

There is no run-time search through overloads. Test a [union](../types/unions.md) to select a body for each possible input.

```ts {file="union.ts" call='ticket()' gives='"No. 9"'}
function format(number: int32): string { return `No. ${number}`; }
function format(text: string): string { return text; }

function show(value: int32 | string): string {
    if (is<int32>(value)) return format(value);
    return format(value);
}

export function ticket(): string { return show(9); }
```

The two calls look alike. The first sees an integer, the second a string. See [how a call is chosen](selection.md) for overlapping signatures.
