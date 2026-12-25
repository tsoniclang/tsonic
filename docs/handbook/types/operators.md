# Operators

## Built in

| Operators | On | Result |
| --- | --- | --- |
| `+` `-` `*` `/` `%` | Two numbers of the same type | That type |
| `+` | Two strings | `string` |
| `**` | An integer and a `uint32` exponent, or two floats of the same type | The type of the left side |
| `-x` `+x` | A number | The same type |
| `&` `\|` `^` `~` | Integers of the same type | That type |
| `<<` `>>` `>>>` | An integer and a `uint32` count | The type of the left side |
| `<` `<=` `>` `>=` | Two numbers of the same type, or two positions in the same text | `boolean` |
| `===` `!==` | Two values of the same simple type, a value and `null`, or two `@reference` objects | `boolean` |
| `!` `&&` `\|\|` | Booleans | `boolean` |
| `??` | A value that may be missing, and a fallback | The present value or the fallback. If the fallback can be `null`, so can the result. |
| `? :` | A condition and two values | The type of the values |

`a += b` is `a = a + b`, but the place `a` is worked out only once, before `b`. From then on `b` can read it, but not change it: `x += x`, `row[0] += row[1]` and `p.x += p.sum()` are fine, and `n += list.pop() ?? 0` is too, but `x += change(x)` is refused with `ACCESS03`. Put the right side into a `const` first. The same goes for `-=`, `*=`, `/=`, `%=`, `&=`, `|=`, `^=`, `**=`, `<<=`, `>>=` and `>>>=`.

[Numbers](../basics/numbers.md) describes overflow and division. The operators for numbers also work on two values of a type parameter if its bound names [numeric types that all have the operator](generics.md#numbers-of-several-types).

## Your own

A class can define `+`, `-`, `*`, `/` and `%`. The operator is a static function with a special name.

```ts run example() = 7
class Vector implements ImplicitlyCopyable {
    readonly x: int32;
    readonly y: int32;
    constructor(x: int32, y: int32) { this.x = x; this.y = y; }

    static [operators.add](a: Vector, b: Vector): Vector {
        return new Vector(a.x + b.x, a.y + b.y);
    }

    static [operators.multiply](a: Vector, by: int32): Vector {
        return new Vector(a.x * by, a.y * by);
    }
}

export function example(): int32 {
    const v = new Vector(1, 2) + new Vector(2, 0) * 3;
    return v.x;               // 7
}
```

The names are `operators.add`, `operators.subtract`, `operators.multiply`, `operators.divide` and `operators.remainder`. The usual precedence applies.

At least one side has to be of the class that defines the operator. `Vector * int32` above does not define `int32 * Vector`; that is a second function with the parameters in the other order.

```ts fails CALL03
class Vector implements ImplicitlyCopyable {
    readonly x: int32;
    constructor(x: int32) { this.x = x; }
    static [operators.multiply](a: Vector, by: int32): Vector { return new Vector(a.x * by); }
}

// ---
export function example(v: Vector): Vector {
    return 3 * v;
}
```

```errors
return 3 * v;
       ^ CALL03 expected Vector found Integer The argument does not match its parameter.
```

An operator reads its two sides. It does not take or change them, so an operand can be used again.

`v += w` works if `v + w` gives a `Vector`.

## Sizes in operators

An operator can have type parameters. With [values as type parameters](../compile-time/static.md), a product of matrices accepts only sizes that fit.

```ts fails CALL06
class Matrix<Rows extends comptime<uint32>, Cols extends comptime<uint32>> {
    static [operators.multiply]<
        A extends comptime<uint32>, B extends comptime<uint32>, C extends comptime<uint32>
    >(left: Matrix<A, B>, right: Matrix<B, C>): Matrix<A, C> {
        return new Matrix<A, C>();
    }
}

export function example(a: Matrix<2, 3>, b: Matrix<4, 5>): void {
    const c = a * b;
}
```

```errors
const c = a * b;
              ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other.
```

## Restrictions

- Only the five arithmetic operators can be defined. `===`, `<`, `[]` and the others cannot.
- An operator has exactly two parameters, both to be read.
- Operators on built-in types cannot be changed.
