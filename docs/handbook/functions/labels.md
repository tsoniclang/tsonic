---
title: "Break, continue and loop labels"
description: "Use `break` to leave a loop and `continue` to skip the rest of a round. A label lets either instruction reach an outer loop."
spec: ["lld/02-functions.md", "lld/03-ownership.md", "lld/20-records-and-patterns.md"]
---

## Stop at the first match

A bare `break` leaves the innermost loop. The code after it can use the result collected so far.

```ts {file="first.ts" call='first()' gives='8'}
export function first(): int32 {
    const sizes = [2, 8, 12];
    let chosen = 0;
    for (const size of sizes) {
        if (size < 5) { continue; }
        chosen = size;
        break;
    }
    return chosen;
}
```

The first round skips the assignment. The second stores 8 and ends the loop. No third round runs.

## Continue at the step

In a `for` with three parts, `continue` still runs the step. In `while` and `do` it reaches the test.

```ts {file="skip.ts" call='odd()' gives='9'}
export function odd(): int32 {
    let sum = 0;
    for (let day = 1; day <= 5; day++) {
        if (day % 2 === 0) { continue; }
        sum += day;
    }
    return sum;
}
```

## Leave two loops at once

Write a name and a colon before the loop. Keep the name on the same line as the jump. In this search the first free seat ends both loops.

```ts {file="seats.ts" call='inspected()' gives='3'}
export function inspected(): int32 {
    const rows = [[true, true], [false, false]];
    let checks = 0;
    search: for (const row of rows) {
        for (const taken of row) {
            checks++;
            if (!taken) { break search; }
        }
    }
    return checks;
}
```

## Skip an entire row

A named `continue` leaves inner loops and starts the next round of the named one. The label can share its name with a variable.

```ts {file="rows.ts" call='complete()' gives='2'}
export function complete(): int32 {
    const rows = [[1, 2], [0, 3], [4, 5]];
    let count = 0;
    rows: for (const row of rows) {
        for (const item of row) {
            if (item === 0) { continue rows; }
        }
        count++;
    }
    return count;
}
```

Each scope left by a jump still runs its cleanup. Inside a [switch](switch.md) use a label to break out of a surrounding loop. A bare `continue` already refers to the loop.

## Name an enclosing loop

A label must name a `while`, `do` or `for` loop in this function. Two open loops cannot share it. An arrow cannot jump into its caller.

```ts {file="typo.ts" refused="LOOP04"}
export function scan(): void {
    rows: while (true) {
        break columns;
    }
}
```

```errors
break columns;
      ^ LOOP04 This label names no loop, or a second one. No loop around this place has this label.
```

Change the jump to `break rows` or drop the name. Unlike TypeScript, a plain block cannot carry a label.
