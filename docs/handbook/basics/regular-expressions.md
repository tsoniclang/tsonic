---
title: "Regular expressions"
description: "A regular expression is a pattern for finding text. Start with a yes or no test, then ask for the matching text and the parts you need."
spec: ["lld/19-regular-expressions.md", "lld/18-text-and-maps.md"]
---

## Check the shape of a ticket

Write the pattern between slashes. This ticket has two capital letters, a dash and three digits. The marks `^` and `$` require the match to reach both ends of the text. Without them a ticket inside a longer sentence could pass.

```ts {file="ticket.ts" call='[valid("AB-123"), valid("AB-4"), valid("old AB-123")]' gives="[true, false, false]"}
export function valid(ticket: string): boolean {
    const pattern: RegExp = /^[A-Z]{2}-\d{3}$/;
    return pattern.test(ticket);
}
```

Brackets give a set of allowed characters. A dash inside the brackets can give a range. The number in braces tells how often to repeat what comes immediately before. The shorthand `\d` means an ASCII digit, from 0 to 9.

## Take the first match

A plus means one or more. Use `find` for the first occurrence of a pattern. It gives a `Match`, or [null](absence.md) when there is no occurrence.

```ts {file="weight.ts" call='[weight("bag 12 kg"), weight("unknown")]' gives='["12", "unknown"]'}
export function weight(label: string): string {
    const match = /\d+/.find(label);
    if (match === null) { return "unknown"; }
    return match.text();
}
```

A match also holds the [positions](characters.md) where it starts and ends. Keeping a match alive keeps the original text in memory.

## Give part of a match a name

Parentheses capture part of a match. Read a group by its number, counting opening parentheses from one, or by a name after `?<`. Group zero gives the whole match.

```ts {file="date.ts" call='month("paid 2026-12")' gives='"12 of 2026"'}
export function month(line: string): string {
    const match = /(?<year>\d{4})-(\d{2})/.find(line);
    if (match === null) { return ""; }
    const year = match.group("year") ?? "";
    const month = match.group(2) ?? "";
    return month + " of " + year;
}
```

A question mark after a group makes it optional. A star allows zero or more occurrences. A group left out of the match gives `null`. A group that took part but matched no characters gives the empty string.

```ts {file="extension.ts" call='[extension("desk"), extension("desk:"), extension("desk:23")]' gives='["none", "", "23"]'}
export function extension(label: string): string {
    const found = /^desk(?::(\d*))?$/.find(label);
    if (found === null) { return "bad label"; }
    return found.group(1) ?? "none";
}
```

The outer `(?:…)` groups the colon and digits without giving them a number. Asking for a group that does not exist is a mistake in the program. A missing match would give `null`. Here the pattern matches and has one group. Asking for the second group [raises an error](../errors/throwing.md) when the program runs, even for a literal pattern.

```ts {file="ticket.ts" call='prefix("AB-123")' throws="The pattern has no such group"}
export function prefix(text: string): string {
    const found = /([A-Z]+)-\d+/.find(text);
    if (found === null) { return ""; }
    return found.group(2) ?? "";
}
```

## Find a group by its positions

A lookbehind checks what comes before a match. Here it checks for a currency followed by a space. The match covers the digits alone. The named group lies before its start. `groupStart` and `groupEnd` can give positions outside the match, or `null` for a group that took no part.

```ts {file="amount.ts" call='amount("paid EUR 15")' gives='"15 EUR"'}
export function amount(line: string): string {
    const found = /(?<=(?<currency>[A-Z]{3}) )\d+/.find(line);
    if (found === null) { return ""; }
    const start = found.groupStart("currency");
    const end = found.groupEnd(1);
    if (start === null || end === null) {
        return "";
    }
    return found.text() + " " + line.slice(start, end);
}
```

## Change how a pattern reads text

Write flags after the last slash, at most once each. The flag `i` ignores case, `m` lets the two anchors match line boundaries and `s` lets a dot include a line break. A dot normally covers one character other than a line break.

```ts {file="heading.ts" call='heading("notes\nTitle: Tea\nPrice: 5")' gives="true"}
export function heading(page: string): boolean {
    return /^title:.*price:/ims.test(page);
}
```

A pattern has no changing search index. A second search with the same inputs gives the same answer.

```ts {file="heading.ts" refused="REG02"}
export function hasTitle(page: string): boolean {
    return /title/g.test(page);
}
```

```errors
return /title/g.test(page);
              ^ REG02 "g" Use only the flags i, m and s, each once. The flag u is always on. There is no flag g. Use findAll or replaceAll
```

Use [findAll or replaceAll](replacement.md) for repetition. Use a starting position and check the match starts there for a sticky search. The flag `y` is refused. Group positions are always available, so `d` is refused too.

## Build a pattern from text

Use `new RegExp` to read a pattern while the program runs. The second argument gives the flags. A bad pattern or flag raises an error at that point. In a string, double each backslash that belongs to the pattern.

```ts {file="search.ts" call='[matches("A12"), matches("B1")]' gives="[true, false]"}
export function matches(label: string): boolean {
    const entry = new RegExp("^a\\d+$", "i");
    return entry.test(label);
}
```

A literal gets checked when the program compiles. A search still needs to run with the program. A [compile-time calculation](../compile-time/comptime.md) cannot run a match.

## Use Unicode patterns

Tsonic uses the Unicode rules of ECMAScript 2024. Whole characters are automatic. Leave out `u`. The set operations of `v` and properties of strings such as `\p{RGI_Emoji}` are unavailable. Character properties such as `\p{Letter}` follow Unicode 17.0.

```ts {file="word.ts" call='[word("冬"), word("café"), word("4")]' gives="[true, true, false]"}
export function word(text: string): boolean {
    return /^\p{Letter}+$/.test(text);
}
```

A slash in a literal must be escaped or inside brackets. Use a literal dash outside a set. Escaped dashes outside sets, octal escapes, flags inside part of a pattern and repeated group names are refused. Repetition bounds must be in increasing order or equal. A pattern may nest groups 256 deep and have at most 32,767 groups.

A pattern may contain the escape `\uD83D`, but this isolated surrogate cannot match anything in a string. Strings contain whole characters, and raw surrogate halves cannot occur in the source either. The two escapes in `/\uD83D\uDE00/` together match `😀`.

Some patterns can take a long time on particular inputs. Set limits on what a caller can supply before accepting patterns or long texts from outside the program.
