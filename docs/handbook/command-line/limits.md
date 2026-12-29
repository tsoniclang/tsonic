---
title: "Reading a compiler limit report"
description: "Tell a limit on compiler work from an error in a program. Find the source of an expensive calculation and reduce it."
spec: ["lld/21-command.md", "lld/07-evaluation.md", "lld/23-code.md", "lld/11-interface.md"]
---

## Limit the number of messages

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

The command normally reports up to 200 findings. Use `--diagnostics` to ask for fewer while correcting a first error. This option affects the report. It gives the compiler no extra space for a calculation.

```sh {project="report"}
npx tsonic new
npx tsonic check --diagnostics 1
npx tsonic build --diagnostics 5
```

## Read a limit on a calculation

A [compile-time expression](../compile-time/comptime.md) runs in the compiler. A recursive function keeps a separate call open for each step down. For three rows the number of seats is 1 + 2 + 3.

```ts {file="index.ts" call="total()" gives="6"}
import { comptime } from "lang:comptime";

function tiers(rows: int32): int32 {
    if (rows === 0) { return 0; }
    return rows + tiers(rows - 1);
}

export function total(): int32 {
    return comptime(tiers(3));
}
```

With `comptime(tiers(300))` on the same line, the next call would need more than 256 open calls. The compiler stops and reports the limit.

```text
The budget for evaluationFrames is exceeded during constant: 256 used, 1
requested, 256 allowed.
  at src/index.ts:3:19, 255 times
  at src/index.ts:7:21
  at src/index.ts:7:12
```

The first place is the call that needs more space. The remaining places lead back to the request. A repeated call site appears once with a count. A limit like this has no diagnostic code and gives no partial answer.

## Compute the same answer without nested calls

The number of rows can change while one calculation stays open. A loop carries the running total and the next row.

```ts {file="index.ts" call="total()" gives="45150"}
import { comptime } from "lang:comptime";

function tiers(rows: int32): int32 {
    let seats = 0;
    for (let row = 1; row <= rows; row += 1) {
        seats += row;
    }
    return seats;
}

export function total(): int32 {
    return comptime(tiers(300));
}
```

The loop still costs steps. If the program learns the number of rows only after it starts, take the number as an input and run the calculation then.

```ts {file="rows.ts" call="seats(300)" gives="45150"}
export function seats(rows: int32): int32 {
    if (rows < 0 || rows > 300) {
        throw new Error("Invalid hall size");
    }
    return rows * (rows + 1) / 2;
}
```

## Find which limit applies

These are the command's limits for one compilation. The work count measures compiler operations. It does not measure elapsed time.

| What the compiler measures | Maximum |
| --- | ---: |
| One settings file | 1 MiB |
| Nesting in that file | 64 levels |
| Modules | 4,096 |
| Source text | 64 MiB |
| Nodes of the parsed sources | 4,000,000 |
| Analysis depth | 512 |
| Work units | 500,000,000 |
| Function instances | 100,000 |
| Evaluation steps | 10,000,000 |
| Open evaluation frames | 256 |
| Evaluation storage | 32 MiB |

A [generated function](../compile-time/code.md) adds its text, parsed nodes and function instance to the same totals. Preparing the text counts toward evaluation. If a generated function asks for another one in a chain, examine the call to `code` where the chain starts.

A source collection larger than 64 MiB gives `FILE03`. An oversized settings file gives `SET01`. These checks happen while reading the input, before the compiler can evaluate a function.
