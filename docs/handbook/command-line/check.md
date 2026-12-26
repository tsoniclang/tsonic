---
title: "Checking a package"
description: "Find source and configuration errors without writing output. Read a diagnostic and use the command's exit status in a script."
spec: ["lld/21-command.md", "lld/13-modules.md"]
---

## Check the whole package

Run `check` in the directory with `tsonic.json`. The command takes no source file argument. Here it follows a relative import from the entry to a helper.

```json {file="tsonic.json" project="shop"}
{ "main": "src/main.ts", "targets": ["js", "mojo"] }
```

```ts {file="stock.ts" project="shop"}
export function stock(): int32 { return 10; }
```

```ts {file="main.ts" project="shop"}
import { stock } from "./stock.ts";

export function main(): void {
    if (stock() < 1) throw new Error("No stock");
}
```

```sh {project="shop" target="js"}
npx tsonic-js check
```

For Mojo, run these commands.

```sh {project="shop" target="mojo"}
pixi run tsonic-mojo check
```

The command prints `Checked 2 modules`. The count includes source modules read from installed libraries. This check leaves the output folder alone. It does not run the application.

## Read a diagnostic

Suppose the entry stores the text of a label in a number. The compiler points at the initializer. The spelling of the code in the message gives you a way to find the same [error in the reference](../reference/errors.md).

```ts {file="main.ts" entry="main" refused="BODY02"}
export function main(): void {
    const quantity: int32 = "six";
}
```

```errors
const quantity: int32 = "six";
                        ^ BODY02 expected int32 found string The value does not have the type that this place asks for.
```

At the terminal the message starts with the file, line, column and code. Lines and columns begin at 1. A column counts UTF-16 units. A line beginning with `related` names a second location, such as the declaration that required a particular type.

Keep the quantity as a number and format it when you need a label.

```ts {file="main.ts" prints="6 packs\n"}
import { console } from "js:globals";

export function main(): void {
    const quantity: int32 = 6;
    console.log(`${quantity} packs`);
}
```

## Choose how many findings to see

The default is 200. Use `--diagnostics` with a positive whole number to set a different maximum. Limiting the report does not make an invalid program pass.

```sh {project="limit" target="js"}
npx tsonic-js new
npx tsonic-js check --diagnostics 5
```

For Mojo, run these commands.

```sh {project="limit" target="mojo"}
pixi run tsonic-mojo new
pixi run tsonic-mojo check --diagnostics 5
```

## Check a library

With no entry or exported JavaScript functions in the settings, `check` reads every source module available to this target. A source library is not emitted on its own. A check of the final application can therefore find a missing [native implementation](../modules/native-files.md) that the source-only check could not find.

```sh {project="packages" target="js"}
npx tsonic-js new --library prices
npx tsonic-js check
```

For Mojo, run these commands.

```sh {project="packages" target="mojo"}
pixi run tsonic-mojo new --library prices
pixi run tsonic-mojo check
```

A package with an entry gets the same checks as [`build`](build.md), including output generation in memory and an inspection of the destination. An actual write can still fail later, for example if the disk fills.

## Interpret the exit status

Success messages go to standard output. Findings and command errors go to standard error.

| Status | Meaning |
| --- | --- |
| 0 | The command succeeded. |
| 1 | Correct the package or the calculation that reached a [limit](limits.md). |
| 2 | Check the command, its options and the current folder. A missing `tsonic.json` is one example. |
| 3 | A system operation failed or the compiler reported a defect. |

For a compiler defect, keep the version, settings, command and smallest program that reproduces the message. The command prints the address for reporting it.

## Stop a script on failure

In a shell, `&&` runs the command on its right only when the one on its left succeeds. This prevents a failed check or build from starting old output.

```sh
npx tsonic-js check && npx tsonic-js build && node out/js/start.mjs
```

For Mojo, run these commands.

```sh
pixi run tsonic-mojo check && pixi run build && ./app
```

For JavaScript, keep the same sequence as the `start` script in `package.json`. Add this property alongside the existing settings and dependencies.

```json
{
    "scripts": {
        "start": "npx tsonic-js check && npx tsonic-js build && node out/js/start.mjs"
    }
}
```

Run the script from the package directory.

```sh
npm start
```
