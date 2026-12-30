---
title: "Replace and split with patterns"
description: "A pattern can change one occurrence or all of them. A function can choose different text for each occurrence."
spec: ["LANGUAGE.md", "VALUES.md"]
---

## Replace the first occurrence or every occurrence

Use `replace` for the first match and `replaceAll` for every match. Both return a new string. The original stays available.

```ts {file="prices.ts" call='prices("4 kg + 8 kg")' gives='"4 kilos + 8 kg / 4 kilos + 8 kilos"'}
export function prices(line: string): string {
    const first = line.replace(/kg/, "kilos");
    const all = line.replaceAll(/kg/, "kilos");
    return first + " / " + all;
}
```

A dollar sign has no special meaning in the replacement. For example, `$1` gives two literal characters.

```ts {file="bill.ts" call='discount("tea 7")' gives='"tea $1"'}
export function discount(label: string): string {
    return label.replace(/(\d+)/, "$1");
}
```

## Calculate the replacement

Pass a function that accepts a [match](regular-expressions.md) and gives a string. The operation calls it immediately, once for each match from left to right. It never keeps the function. If a call fails, the error reaches the caller and there is no result string.

```ts {file="labels.ts" call='label("A:4 B:7")' gives='"4 of A 7 of B"'}
function item(match: Match): string {
    const name = match.group(1) ?? "";
    const count = match.group(2) ?? "";
    return count + " of " + name;
}

export function label(text: string): string {
    return text.replaceAll(/([A-Z]):(\d+)/, item);
}
```

An [arrow function](../functions/arrows.md) can do the same job in the call. The parameter gets its type from `replaceAll`.

```ts {file="links.ts" call='mark("See #42 or #63")' gives='"See [#42] or [#63]"'}
export function mark(message: string): string {
    return message.replaceAll(/#\d+/, match => "[" + match.text() + "]");
}
```

## Split a line into fields

Use a pattern to accept several separators. A vertical bar means either alternative. Only the parts between matches go into the [list](../collections/lists.md). Even if parentheses capture the separators, the result leaves them out.

```ts {file="fields.ts" call='fields("red; green, blue")' gives='"red / green / blue"'}
export function fields(line: string): string {
    const parts = line.split(/(;|,)\s*/);
    return parts.join(" / ");
}
```

## Handle an empty match

Two slashes begin a comment. Use an empty group `/(?:)/` for a pattern that matches no characters. After such a match, `replaceAll` and `findAll` move on by a whole character. They visit the last position once.

```ts {file="boundaries.ts" call='mark("😀")' gives='"-😀-"'}
export function mark(text: string): string {
    return text.replaceAll(/(?:)/, "-");
}
```

Splitting at empty matches separates characters without adding a field at either end. Empty input gives no fields when the pattern matches it, and a single empty field otherwise.

```ts {file="characters.ts" call='[letters("a😀"), fields()]' gives='["a/😀", "0 and 1"]'}
export function letters(text: string): string {
    return text.split(/(?:)/).join("/");
}

export function fields(): string {
    const parts = "".split(/(?:)/);
    const whole = "".split(/x/);
    return `${parts.len()} and ${whole.len()}`;
}
```

## Start at a specific position

A second argument to `find` sets the first position to search. A match may start later. To require a match at that exact place, [compare the two positions](characters.md#match-a-position-to-its-text). The pattern can still see earlier text, including the letter before a word boundary.

```ts {file="unit.ts" call='[unit("10kg"), unit("10 kg")]' gives='["kg", "unknown"]'}
export function unit(label: string): string {
    const amount = /^\d+/.find(label);
    if (amount === null) { return "unknown"; }
    const name = /(?<=\d)[a-z]+/.find(label, amount.end());
    if (name === null) { return "unknown"; }
    if (name.start().compare(amount.end()) !== 0) { return "unknown"; }
    return name.text();
}
```

## Total the times on a work sheet

Use `findAll` to visit successive matches. The loop asks for each match as it goes, so it can stop early. Each entry here records whole hours, minutes or both. The pattern allows one or more spaces between the amount and the unit.

```ts {file="hours.ts" call='worked("Meetings 2 h, review 35 min, mail 5 min")' gives='"2 h 40 min"'}
import { add, multiply } from "common:checked";

function minutes(entry: Match): uint32 {
    const digits = entry.group(1) ?? "";
    const amount = parseUint32(digits);

    if (amount === null) {
        throw new Error("Time is too large");
    }
    if ((entry.group(2) ?? "") === "h") {
        return multiply(amount, 60);
    }
    return amount;
}

function format(total: uint32): string {
    const hours = total / 60;
    const left = total % 60;
    return `${hours} h ${left} min`;
}

export function worked(sheet: string): string {
    let total: uint32 = 0;
    for (const entry of /(\d+) +(h|min)\b/.findAll(sheet)) {
        total = add(total, minutes(entry));
    }
    return format(total);
}
```
