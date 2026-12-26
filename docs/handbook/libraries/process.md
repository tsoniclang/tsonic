---
title: "Processes and the console"
description: "Print a message, read arguments and environment variables, and set the status returned to the caller."
spec: ["lld/16-our-libraries.md", "lld/13-modules.md", "lld/15-iteration-and-async.md"]
---

## Print a line

Install the [globals and Node packages](../modules/packages.md) for these examples. A call of `console.log` writes a line including the final line break. Use a [template string](../basics/strings.md) to include values in the message.

```ts {file="report.ts" prints="3 orders\n"}
import { console } from "js:globals";

export function main(): void {
    const orders = 3;
    console.log(`${orders} orders`);
}
```

## Write without a line break

Standard output is the text that a shell sends to the screen, a file or another program. `stdout()` gives you the stream. Its `write` method adds exactly the text you supply.

```ts {file="line.ts" prints="12,15,18\n"}
import { stdout } from "node:process";

export function main(): void {
    const out = stdout();
    out.write("12,");
    out.write("15,");
    out.write("18\n");
}
```

Standard error carries separate messages for the person running the program. Use `console.error` for those. The normal output of this example contains just the price. The warning goes to standard error.

```ts {file="price.ts" prints="100\n"}
import { console } from "js:globals";

export function main(): void {
    console.error("Using the default price");
    console.log("100");
}
```

## Read the first argument

`argv()` returns a [list](../collections/lists.md) of strings.
User arguments start at index 2 on every target. Check the count
before indexing.

| Target | What the first two entries contain |
| --- | --- |
| JavaScript under Node | The executable and the script. |
| Mojo | The program path in both positions. |
| C# | The process path and the first entry from `Environment.GetCommandLineArgs()`. |
| Rust | The executable path and the first argument supplied by the host, usually the name used to start the program. |

```ts {file="greet.ts" prints="Hello, guest\n"}
import { argv } from "node:process";
import { console } from "js:globals";

export function main(): void {
    const args = argv();
    const name = args.count > 2 ? args[2] : "guest";
    console.log("Hello, " + name);
}
```

## Read an environment variable

`env` gives `null` for a missing name. An empty string is a value. The [default operator](../basics/absence.md) keeps it. This example supplies a value in the current process before looking it up. It leaves the parent shell unchanged.

```ts {file="currency.ts" prints="EUR\n"}
import { env, environment } from "node:process";
import { console } from "js:globals";

export function main(): void {
    environment().set("SHOP_CURRENCY", "EUR");
    console.log(env("SHOP_CURRENCY") ?? "USD");
}
```

## Report success or failure

A caller such as a script looks at the exit status. Zero usually means success. `setExitCode` sets the status for a normal return. It lets the program finish writing and run cleanup. `exitCode()` lets the program inspect the setting. Passing `null` clears it.

```ts {file="status.ts" prints="2\ncleared\n"}
import { exitCode, setExitCode } from "node:process";
import { console } from "js:globals";

export function main(): void {
    setExitCode(2);
    console.log(`${exitCode() ?? 0}`);
    setExitCode(null);
    if (exitCode() === null) {
        console.log("cleared");
    }
}
```

## Choose a report format

This program gives the command line priority over the environment, then uses a default. It accepts two formats. For an unknown format it gives a diagnostic and sets the exit status. With neither setting it writes a table.

```ts {file="orders.ts" prints="item,price\nTea,120\nRice,90\n"}
import { argv, env, setExitCode, stdout } from "node:process";
import { console } from "js:globals";

function format(): string {
    const args = argv();
    if (args.count > 2) { return args[2]; }
    return env("ORDER_REPORT_FORMAT") ?? "csv";
}

function line(item: string, price: int32, mode: string): string {
    if (mode === "csv") {
        return `${item},${price}`;
    }
    return `${item} costs ${price} cents`;
}

export function main(): void {
    const mode = format();
    if (mode !== "csv" && mode !== "text") {
        console.error("Expected csv or text");
        setExitCode(2);
        return;
    }
    const out = stdout();
    if (mode === "csv") {
        out.write("item,price\n");
    }
    out.write(line("Tea", 120, mode) + "\n");
    out.write(line("Rice", 90, mode) + "\n");
}
```
