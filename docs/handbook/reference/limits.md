---
title: "Limits on programs and compilation"
description: "Use these limits to interpret a compiler report or choose a representation. A limit on compiler work applies to one build. It places no corresponding limit on calls in the finished program."
spec: ["VALUES.md", "lld/07-evaluation.md", "lld/11-interface.md", "lld/19-regular-expressions.md", "lld/21-command.md"]
---

## Select a range

The [number table](../basics/numbers.md#choose-a-range) gives all integer ranges. Width is fixed on every target. An index, an element count and a byte count have type `uint32`. That type has room for 4,294,967,295, but a particular machine may have much less space.

```ts {file="bytes.ts" call="largest()" gives="4294967295"}
export function largest(): uint32 {
    return 4_294_967_295;
}
```

The greatest representable index is different from the greatest valid index of a particular collection. Three entries give positions zero through two.

```ts {file="shelf.ts" refused="INDEX01"}
export function last(): string {
    const labels = ["A", "B", "C"];
    return labels[3];
}
```

```errors
return labels[3];
              ^ INDEX01 expected 3 found 3 The index is outside the collection bounds.
```

Use [Index.from](../collections/indexes.md) to check an input before reading. The type of the index records the size it was checked against.

```ts {file="shelf.ts" call="[label(2), label(3)]" gives='["C", "Missing"]'}
export function label(number: uint32): string {
    const labels = ["A", "B", "C"];
    const position = Index.from<3>(number);
    if (position === null) { return "Missing"; }
    return labels[position];
}
```

## Check a character or a pattern

A character number runs from zero through `0x10FFFF`, excluding the range `0xD800` through `0xDFFF` reserved for surrogate halves. Use [fromCode](members.md#convert-characters-and-numbers) for a number supplied by the user.

```ts {file="character.ts" call="[valid(0x10FFFF), valid(0x110000), valid(0xD800)]" gives="[true, false, false]"}
export function valid(number: uint32): boolean {
    return fromCode(number) !== null;
}
```

A [regular expression](../basics/regular-expressions.md) can nest groups 256 levels deep and have at most 32,767 groups. For a pattern literal the compiler reports a mistake at the source. A pattern built from a string can throw when the constructor runs.

## Check the project settings

The [command](../command-line/limits.md#find-which-limit-applies) lists the budgets for a build. One settings file can use 1 MiB and 64 levels of nesting. One MiB is 1,048,576 bytes.

| Code | Where to look |
| --- | --- |
| `SET01` | Check UTF-8, syntax, depth and size of the named settings file. |
| `SET02` | Remove an unknown or repeated field. |
| `SET03` | Supply a required field or correct its value. |
| `FILE01` | Include the selected target in the package settings. |
| `FILE03` | Reduce the combined source size to 64 MiB or less. |
| `FILE04` | Choose a separate [output folder](../command-line/build.md) that the command can write. |

## Read the cost of a constant

A required calculation in [comptime](../compile-time/comptime.md) shares its allowance with the other calculations in the project. This includes work needed to generate functions and to evaluate [fixed sizes and static arguments](../compile-time/static.md), including one calculation for each distinct application of an open request. The three allowances measure different things.

| Allowance | Limit | What counts |
| --- | ---: | --- |
| Steps | 10,000,000 | Operations, repeat visits to a loop, cleanup and work on data |
| Frames | 256 | Open calls, including ones waiting for another calculation |
| Bytes | 33,554,432 | Storage charged for calls and for values such as objects and text |

Returning from a call frees a frame. Steps and bytes already charged stay on the account. Even a loop with an empty body uses steps. A limit report gives the amount already used and the next request. See [an example with nested calls](../command-line/limits.md#read-a-limit-on-a-calculation).

```ts {file="labels.ts" call="cards()" gives="120"}
import { comptime } from "lang:comptime";

function foldedCards(packs: int32): int32 {
    let cards = 0;
    for (let pack = 0; pack < packs; pack++) {
        cards += 12;
    }
    return cards;
}

export function cards(): int32 {
    return comptime(foldedCards(10));
}
```

A limit report has no compiler error code. A failed calculation within the allowance can instead give `CONST04`. For example, a required division by zero fails during compilation.

```ts {file="cost.ts" refused="CONST04"}
import { comptime } from "lang:comptime";

export function cost(): int32 {
    return comptime(120 / 0);
}
```

```errors
return comptime(120 / 0);
       ^ CONST04 found ZeroDivisor A required compile-time evaluation failed. Division by zero
```

Check the divisor first if no units is a valid input.

```ts {file="cost.ts" call="cost()" gives="0"}
import { comptime } from "lang:comptime";

function each(cents: int32, units: int32): int32 {
    if (units === 0) { return 0; }
    return cents / units;
}

export function cost(): int32 {
    return comptime(each(120, 0));
}
```
