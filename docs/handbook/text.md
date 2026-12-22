# Strings and booleans

## Strings

A `string` is a sequence of Unicode characters that never changes. Strings are written with single or double quotes.

```ts run example("ja") = true
export function example(answer: string): boolean {
    return answer === "ja" || answer === 'oui';
}
```

Strings can be compared with `===` and `!==`, passed around and stored. Copying a string costs nothing you need to think about.

The language itself can do nothing else with them. There is no `+`, no `length`, no indexing and no template string.

```ts fails BODY03
export function greet(name: string): string {
    return "Hello " + name;
}
```

```errors
return "Hello " + name;
       ^ BODY03 expected Numeric found String An operand has an incompatible type for this operation.
```

The reason is that these operations depend on how text is stored. JavaScript counts in units of 16 bits, other platforms count bytes, and the same program would give different results. A program uses [external functions](external.md) of its platform for work with text.

## Escapes

| Written | Means |
| --- | --- |
| `\'` `\"` `\\` | A quote or a backslash |
| `\n` `\r` `\t` `\b` `\f` `\v` | Line feed, carriage return, tab, backspace, form feed, vertical tab |
| `\0` | The character with number 0 |
| `\x41` | The character with this two-digit hexadecimal number |
| `\u00e9` `\u{1F600}` | The character with this hexadecimal number |
| A backslash at the end of a line | The string goes on in the next line |

Other escapes are errors. JavaScript ignores the backslash in `"\d"`, which hides mistakes.

```ts fails SYN11
export function pattern(): string {
    return "\d";
}
```

```errors
return "\d";
        ^ SYN11 Unknown string escape. Use the character directly or double the backslash.
```

A string always holds whole characters. Half of a surrogate pair, such as `"\ud83d"` alone, is an error.

## Comparing

Strings are equal if they have the same characters. An `é` written as one character and an `é` made of `e` and an accent are different. The operators `<` and `>` do not work on strings, because the order of words depends on the language of the reader.

## Booleans

A `boolean` is `true` or `false`. The operators are `!`, `&&` and `||`. The right side of `&&` and `||` is only evaluated if the left side does not decide.

```ts run [example(0), example(5)] = [false, true]
export function example(n: int32): boolean {
    return n !== 0 && 10 / n === 2;    // never divides by zero
}
```

Both sides must be booleans, and so is the result. `name || "unknown"` is an error; use `??` for a [missing value](absence.md).

A condition is a boolean too. There is no conversion from numbers or strings.

```ts fails BODY03
export function example(name: string): int32 {
    return name ? 1 : 0;
}
```

```errors
return name ? 1 : 0;
       ^ BODY03 expected Boolean found String An operand has an incompatible type for this operation.
```
