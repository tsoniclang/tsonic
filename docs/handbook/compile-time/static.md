---
title: "Inputs known at compile time"
description: "Some operations need a value before the program starts. A known scalar, a static parameter and a required calculation can each supply one."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/07-evaluation.md", "lld/17-arrays.md"]
---

## Use an immutable local

A local initialized from known numbers and built-in operations can give a fixed position. The compiler rejects a position it knows is outside the array.

```ts {file="position.ts" refused="INDEX01"}
export function quota(): int32 {
    const row = [4, 6, 8];
    const end: uint32 = 1 + 2;
    return row[end];
}
```

```errors
return row[end];
           ^ INDEX01 expected 3 found 3 The index is outside the collection bounds.
```

The last position in this row is two. A checked conversion or another immutable scalar can be part of the calculation.

```ts {file="last.ts" call='quota()' gives='8'}
export function quota(): int32 {
    const row = [4, 6, 8];
    const size: uint32 = 3;
    const last = size - 1;
    return row[last];
}
```

## Distinguish a call from a known value

An ordinary function call can supply an index at run time. It cannot by itself supply a type argument. A `const` binding does not make the call a required evaluation.

```ts {file="call.ts" refused="KIND03"}
function capacity(): uint32 { return 4; }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function seats(): uint32 {
    const count = capacity();
    return size<count>();
}
```

```errors
return size<count>();
            ^ KIND03 Supply a compile-time value of the required type.
```

Request the value explicitly when it must be available for the type.

```ts {file="ask.ts" call='seats()' gives='4'}
function capacity(): uint32 { return 4; }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function seats(): uint32 {
    const count = comptime(capacity());
    return size<count>();
}
```

A mutable local, an ordinary input, a field read, a borrow or an overloaded operator cannot provide this knowledge just because an optimizer might predict its value.

## Check both sides of a choice

To use a conditional directly as a known scalar, the compiler needs constant inputs on both sides. Here the call to `capacity` prevents that even though the other branch wins.

```ts {file="conditional.ts" refused="KIND03"}
function capacity(): uint32 { return 9; }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function seats(): uint32 {
    const count: uint32 = true ? 4 : capacity();
    return size<count>();
}
```

```errors
return size<count>();
            ^ KIND03 Supply a compile-time value of the required type.
```

With an explicit request the compiler can run the choice. It never reaches the failing call.

```ts {file="selected.ts" call='seats()' gives='4'}
function capacity(): uint32 { throw new Error("No room"); }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function seats(): uint32 {
    const count = comptime(true ? uint32(4) : capacity());
    return size<count>();
}
```

## Evaluate separately for each size

A [static parameter](../generics/values.md) becomes known once the arguments to the generic function are fixed. The request can use that parameter.

```ts {file="scale.ts" call='areas()' gives='"9 and 25"'}
function square(side: uint32): uint32 { return side * side; }

function area<N extends comptime<uint32>>(): uint32 {
    return comptime(square(N));
}

export function areas(): string {
    return `${area<3>()} and ${area<5>()}`;
}
```

## Include the test in the input

A test around a request cannot change the actual value being supplied. Here the local is known to be absent. Even though the program returns first, the compiler must process the request.

```ts {file="outside.ts" refused="CONST03"}
function square(n: uint32): uint32 { return n * n; }

export function area(): uint32 {
    const length: uint32 | null = null;
    if (length === null) return 0;
    return comptime(square(length));
}
```

```errors
return comptime(square(length));
                       ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant. The tested value is null here.
```

Make the test part of the request. The square operation now runs only for a present length. The answer also supplies a static argument without relying on facts from the surrounding body.

```ts {file="inside.ts" call='area()' gives='0'}
function square(n: uint32): uint32 { return n * n; }
function size<N extends comptime<uint32>>(): uint32 { return N; }

export function area(): uint32 {
    const length: uint32 | null = null;
    const cells = comptime(length === null ? uint32(0) : square(length));
    return size<cells>();
}
```

A failure during mandatory evaluation is reported at compile time. An ordinary run-time calculation that can fail keeps its usual [error handling](../errors/throwing.md).
