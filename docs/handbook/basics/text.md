# Strings and booleans

## Strings

A `string` is a sequence of Unicode characters that never changes. Strings are written with single or double quotes.

```ts run example("ja") = true
export function example(answer: string): boolean {
    return answer === "ja" || answer === 'oui';
}
```

Strings can be compared with `===` and `!==`, passed around and stored. Copying a string costs nothing you need to think about.

## Joining

`+` joins two strings, and `+=` adds to a variable. A template is written with backquotes. It can take strings, numbers and booleans, and it can go over several lines.

```ts run example("Ada", 36) = "Ada is 36"
export function example(name: string, age: int32): string {
    return `${name} is ${age}`;
}
```

`+` does not turn a number into text.

```ts fails BODY03
export function greet(count: int32): string {
    return "Pages: " + count;
}
```

```errors
return "Pages: " + count;
                   ^ BODY03 expected string found int32 An operand has an incompatible type for this operation.
```

A `float64` and a `float32` are written with the fewest digits that give the same number again, so `0.1` is `0.1`.

A long text is best collected in a `string[]` and joined at the end with `parts.join("")`. `+=` in a loop can copy the text again each time.

## Members

| Written | Result |
| --- | --- |
| `a.isEmpty` | Whether there is no character |
| `a.contains(b)`, `a.startsWith(b)`, `a.endsWith(b)` | `true` or `false` |
| `a.compare(b)` | Less than 0, 0 or more than 0, by the numbers of the characters |
| `a.split(b)` | A `string[]`. An empty `b` is an error at run time. |
| `a.replaceAll(b, c)` | `a` with `c` in the place of every `b`. `$` has no meaning. An empty `b` is an error at run time. `b` can also be a [pattern](regular-expressions.md#replacing-and-splitting). |
| `parts.join(b)` | One string from a `string[]` or a [part](../collections/slices.md) of it |
| `a.trim()` | The string without white space at both ends |
| `a.upper()`, `a.lower()` | The string in upper or lower case by the rules of Unicode 17.0, without regard to a language |
| `a.characterCount`, `a.byteCount` | The number of characters, and of bytes in UTF-8. Both read the whole string. |
| `a.toBytes()`, `string.fromBytes(data)` | Bytes in UTF-8, and back. `data` is a `Slice<uint8>`, so a list, an array or a part fits. The second gives `null` if the bytes are no text. |
| `int32.parse(a)`, and the same for each number type | The number, or `null` |

```ts run example("3,x,4") = 7
export function example(text: string): int32 {
    let sum: int32 = 0;
    for (const part of text.split(",")) {
        sum += int32.parse(part) ?? 0;
    }
    return sum;
}
```

## Characters

A loop goes over the characters. Each one is a number of type `uint32`. The number of a character that you know is written `"a".code`.

```ts run example("a, b, c") = 2
export function example(text: string): uint32 {
    let commas: uint32 = 0;
    for (const c of text) {
        if (c === ",".code) commas += 1;
    }
    return commas;
}
```

`string.fromCode(c)` makes a string from such a number, or `null` if there is no such character.

There is no `length` and no `text[0]`. JavaScript counts in units of 16 bits and other platforms count bytes, so the same program would give different results.

## Positions

A place in a string is a value of type `Position`. It comes from the string itself.

```ts run example("name = Ada") = "= Ada"
export function example(line: string): string {
    const at = line.find("=");
    return at === null ? line : line.slice(at);
}
```

| Written | Result |
| --- | --- |
| `text.start`, `text.end` | The two ends |
| `text.find(b)`, `text.find(b, from)`, `text.findLast(b)` | Where `b` begins, or `null` |
| `text.slice(p)`, `text.slice(p, q)` | The part from `p` to the end, or up to `q` |
| `p.after(b)` | The position behind `b` if it stands at `p`, or `null` |
| `p.next()`, `p.previous()` | One character on or back, or `null` |
| `p.code` | The number of the character at `p`, or `null` at the end |
| `p === q`, `p < q` | Compares two positions |
| `text.offset16(p)`, `text.at16(n)` | The number of the position in units of 16 bits, and back |

A position belongs to its text. Using it with a text that is not equal is an error at run time.

## Escapes

| Written | Means |
| --- | --- |
| `\'` `\"` `\\` | A quote or a backslash |
| `` \` `` `\$` | A backquote or a dollar sign, in a template |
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

Strings are equal if they have the same characters. An `é` written as one character and an `é` made of `e` and an accent are different. The operators `<` and `>` do not work on strings, because the order of words depends on the language of the reader. `compare` gives one fixed order.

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
       ^ BODY03 expected boolean found string An operand has an incompatible type for this operation.
```
