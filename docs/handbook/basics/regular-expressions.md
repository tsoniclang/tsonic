# Regular expressions

A pattern between slashes is a value of the type `RegExp`. The compiler checks it. No import is needed.

```ts run [example("2026-12-23"), example("today")] = ["2026", ""]
const date = /(?<year>\d{4})-(\d{2})-(\d{2})/;

export function example(text: string): string {
    const found = date.find(text);
    if (found === null) return "";
    return found.group("year") ?? "";
}
```

What a pattern matches is the same as in the 2024 edition of ECMAScript with the flag `u`, on every platform. Character properties such as `\p{L}` and case-insensitive matching follow Unicode 17.0. Node 26.13.1 uses that version.

## Searching

| Call | Result |
| --- | --- |
| `r.test(text)` | whether there is a match |
| `r.find(text)`, `r.find(text, from)` | the first `Match`, from the beginning or from a position, or `null` |
| `r.findAll(text)` | all matches one after the other, for a loop |

A `RegExp` never changes. It has no `lastIndex`, so the same call always gives the same result.

```ts run example() = "one+two"
export function example(): string {
    let result = "";
    for (const word of /\w+/.findAll("one, two")) {
        if (result !== "") result += "+";
        result += word.text;
    }
    return result;
}
```

## A match

| Member | Meaning |
| --- | --- |
| `m.text` | the text that matched |
| `m.start`, `m.end` | its positions |
| `m.group(1)`, `m.group("year")` | the text of a group, or `null` if the group took no part |
| `m.groupStart(1)`, `m.groupEnd(1)` | the positions of a group, or `null` |

Group 0 is the whole match. A number or a name that the pattern does not have is an [error](../failure/errors-in-programs.md) when the program runs.

## Replacing and splitting

`replace` changes the first match and `replaceAll` every match. The new text is used as it is: `$` has no meaning in it. A function gets each match and gives the new text.

```ts run [spaces(), louder(), parts()] = ["a b c", "ONE two", 3]
export function spaces(): string {
    return "a  b   c".replaceAll(/\s+/, " ");
}

export function louder(): string {
    return "one two".replace(/\w+/, (m) => m.text.upper());
}

export function parts(): uint32 {
    return "a, b,c".split(/,\s*/).count;
}
```

## Patterns that are made while the program runs

`new RegExp(pattern, flags)` makes a pattern from two texts. A wrong pattern is an error that the program can catch.

```ts run [example("a+"), example("(")] = [true, false]
export function example(pattern: string): boolean {
    try {
        return new RegExp(pattern, "i").test("AAA");
    } catch {
        return false;
    }
}
```

## Mistakes

A mistake in a literal is found by the compiler, with its place.

```ts fails REG01
export function example(text: string): boolean {
    return /(a|b/.test(text);
}
```

```errors
return /(a|b/.test(text);
        ^ REG01 "(" This is no pattern. This group has no end
```

## Differences from JavaScript

| JavaScript | Tsonic |
| --- | --- |
| `r.exec(text)`, `text.match(r)` | `r.find(text)` |
| the flag `g`, `text.matchAll(r)` | `findAll`, `replaceAll` |
| the flag `y` | `r.find(text, from)`, and compare `m.start` with the position |
| the flag `u` | always on |
| the flags `d` and `v` | Positions are always there. The set operations of `v` are not possible. |
| `$1` and `$&` in the new text | a function |
| escapes that are only allowed without `u`, such as `\-` outside of `[…]` | the character without the backslash |

The flags `i`, `m` and `s` are the same as in JavaScript. A newer JavaScript engine may also accept flags inside a group, such as `(?i:a)`, or the same group name in different alternatives. Tsonic refuses both.

Some patterns need very long for some texts, as in JavaScript. Take this into account if patterns or texts come from other people.
