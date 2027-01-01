---
title: "Members of strings and collections"
description: "Find which operation reads an element, lends part of a value or changes a collection. The examples show the type of the source and the result of each call."
spec: ["VALUES.md", "LANGUAGE.md", "RESOURCES.md"]
---

## Read or change text

A [string](../basics/strings.md) never changes. Operations that produce text give you a result to use or store. In the table `s` and `t` are strings.

| Write | Result |
| --- | --- |
| `s.isEmpty()` | Whether the string has no characters |
| `s.byteCount()`, `s.characterCount()` | Number of UTF-8 bytes or Unicode characters, each a `uint32` |
| `s.compare(t)` | An `int32` below, equal to or above zero in character order |
| `s.contains(t)` | Whether `t` occurs anywhere |
| `s.startsWith(t)`, `s.endsWith(t)` | Whether `t` occurs at the start or end |
| `s.trim()` | String without surrounding Unicode white space |
| `s.toLowercase()`, `s.toUppercase()` | String in lower or upper case, independent of locale |
| `s.split(t)` | A list of strings separated by `t` |
| `s.replaceAll(t, by)` | String with each occurrence of `t` replaced by `by` |
| `parts.join(t)` | One string with `t` between the elements of a string list or slice |

A string separator for `split` or a search string for `replaceAll` must have at least one character. Use a [pattern](#find-a-pattern) to match a varying separator.

```ts {file="towns.ts" call='towns("  Bern / Basel / Zug  ")' gives='"Bern, Basel, Zug"'}
export function towns(route: string): string {
    return route.trim().split(" / ").join(", ");
}
```

## Convert characters and numbers

A character number is a `uint32`. [Character positions](../basics/characters.md) let you handle text one whole character at a time.

| Write | Result |
| --- | --- |
| `char("A").code` | Scalar number of a character |
| `fromCode(n)` | String with that character, or `null` for an invalid number |
| `s.toBytes()` | UTF-8 bytes as `uint8[]` |
| `fromBytes(bytes)` | String decoded from a slice of UTF-8 bytes, or `null` |
| `parseInt32(s)` | Number or `null`. Use the function for the [number type](../basics/numbers.md), such as `parseUint32` |

```ts {file="seats.ts" call='[seats("12"), seats("two")]' gives="[12, 0]"}
export function seats(label: string): uint32 {
    return parseUint32(label) ?? 0;
}
```

## Find a place in a string

A `Position` stores an offset. Use it with its original text. Another string accepts it when the offset is also a valid boundary there. In the table `p` and `q` are positions and `n` is a `uint32`.

| Write | Result |
| --- | --- |
| `s.start()`, `s.end()` | Before the first or after the last character |
| `s.find(t)`, `s.find(t, p)` | First position of `t` from the start or from `p`, or `null` |
| `s.findLast(t)` | Last position of `t` or `null` |
| `s.after(p, t)` | Position after `t` if it begins at `p`, otherwise `null` |
| `s.next(p)`, `s.previous(p)` | One character forwards or back, or `null` at the boundary |
| `p.compare(q)` | An `int32` below, equal to or above zero in the order of the text |
| `s.code(p)` | Number of the character following `p`, or `null` at the end |
| `s.slice(p)`, `s.slice(p, q)` | Text from `p` to the end or up to `q`, excluding `q` |
| `s.offset8(p)` | Number of UTF-8 bytes before `p` |
| `s.at8(n)` | Position at that UTF-8 byte boundary, including the end, or `null` |
| `s.offset16(p)` | Number of UTF-16 code units before `p` |
| `s.at16(n)` | Position at that UTF-16 offset, or `null` if it is no character boundary |

```ts {file="path.ts" call='[name("out/log.txt"), name("log.txt")]' gives='["log.txt", "log.txt"]'}
export function name(path: string): string {
    const slash = path.findLast("/");
    if (slash === null) { return path; }
    return path.slice(path.after(slash, "/") ?? path.end());
}
```

## Find a pattern

Write a [regular expression](../basics/regular-expressions.md) as a literal or construct a `RegExp` from a string and optional flags. Here `r` is a pattern, `s` is text and `m` is a `Match`.

| Write | Result |
| --- | --- |
| `r.test(s)` | Whether the text has a match |
| `r.find(s)`, `r.find(s, p)` | First match from the start or from position `p`, or `null` |
| `r.findAll(s)` | Matches in order for a loop |
| `s.replace(r, by)`, `s.replaceAll(r, by)` | Text with the first or all matches replaced by a string or by the result of a function on each match |
| `s.split(r)` | List of strings between matches, excluding captured groups |
| `m.text()`, `m.start()`, `m.end()` | Matched text and its two positions in `s` |
| `m.group(k)` | Text of a numbered or named group, or `null` if it took no part |
| `m.groupStart(k)`, `m.groupEnd(k)` | Corresponding positions or `null` |

Group zero is the whole match. Asking for a group outside the pattern throws. A group that matches the empty string gives `""`.

```ts {file="ticket.ts" call='ticket("Seat D-12")' gives='"12"'}
export function ticket(label: string): string {
    const found = /[A-Z]-(?<place>\d+)/.find(label);
    if (found === null) { return "unassigned"; }
    return found.group("place") ?? "unassigned";
}
```

## Access arrays, lists and slices

For a [fixed array](../collections/arrays.md) the type gives the size. A [list](../collections/lists.md) and a [slice](../collections/slices.md) have a `len()` member. Each index and count is a `uint32` unless an array uses a checked `Index`.

| Write | Result |
| --- | --- |
| `Index.from<3>(i)` | Checked `Index<3>` for a three-element array. Throws if `i >= 3` |
| `a[i]` | Element that can be read or borrowed, and changed when the source permits |
| `a.slice(i)`, `a.slice(i, j)` | Borrowed slice starting at `i`, ending just before `j` or at the end |
| `const [left, right] = a.split(i)` | Two separate slices, the first with `i` elements |
| `a.swap(i, j)` | Swaps two elements in a writable source |
| `replace(a[i], value)` | Stores the replacement and returns the previous element |

A [collection of your own](../collections/indexed.md) can offer bracket access through `[operators.index]` and a loop through `[operators.iterate]`.

```ts {file="routes.ts" call="route()" gives='"North → West → East"'}
export function route(): string {
    let stops = ["North", "East", "West"];
    stops.swap(1, 2);
    return stops.slice(0).join(" → ");
}
```

## Change the size of a list

These operations need a writable list `a`. Adding and inserting take ownership of the new element. The list keeps the order of the other elements.

| Write | Result |
| --- | --- |
| `a.len()` | Current number of elements |
| `a.push(value)` | Puts the value at the end |
| `a.insert(i, value)` | Puts the value at `i`. The count itself selects the end |
| `a.pop()` | Removes and gives back the last element, or `null` for an empty list |
| `a.remove(i)` | Removes and returns the element at `i` |
| `a.clear()` | Releases all elements |
| `a.reserve(n)` | Requests space for `n` additional elements, keeping the count |
| `a.resize(n, value)` | Releases excess elements or adds copies of the given value to reach `n` |

When the element type includes `null`, use `remove` after checking the count. There is no `pop` because `null` could mean an element or an empty list.

```ts {file="queue.ts" call="first()" gives='"Urgent"'}
export function first(): string {
    let jobs: string[] = ["Regular"];
    jobs.insert(0, "Urgent");
    return jobs.remove(0);
}
```

## Look up a key

A [map](../collections/maps.md) stores a value for each key. A [set](../collections/sets.md) holds keys alone. Keys can be integers, strings or booleans. Both collections visit them in insertion order.

| Write | Result |
| --- | --- |
| `m.len()`, `s.len()` | Number of entries |
| `m.containsKey(k)`, `s.contains(k)` | Whether the key is present |
| `m.set(k, v)` | Adds or replaces the value, releasing any previous value |
| `m.replace(k, v)` | Stores the new value and returns the old one or `null` |
| `m.get(k)` | A read borrow of the value, or `null` for an absent key. Give the result a type such as `int32 \| null` to copy it |
| `m[k]` | The stored value as a place. A missing key throws |
| `m.remove(k)` | Removed value or `null` |
| `s.insert(k)`, `s.remove(k)` | Whether this operation added or removed the key |
| `m.clear()`, `s.clear()` | Releases the entries |
| `m.reserve(n)`, `s.reserve(n)` | Requests room for `n` additional entries |

With a value type that includes `null`, a map has no `get`, `replace` or `remove`. Use `containsKey` before indexing. In a map loop read `entry.key` and `entry.value`. A set loop gives each key directly.

```ts {file="letters.ts" call="groups()" gives='"A 2, B 1"'}
export function groups(): string {
    let counts = new Map<string, uint32>();
    for (const label of ["A", "B", "A"]) {
        counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    let result: string[] = [];
    for (const entry of counts) {
        result.push(`${entry.key} ${entry.value}`);
    }
    return result.join(", ");
}
```
