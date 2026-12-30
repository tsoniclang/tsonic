---
title: "Checking a package"
description: "Find source and configuration errors without writing output. Read a diagnostic and use the command's exit status in a script."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md"]
---

## Check the whole package

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](build.md) separately. Node runs JavaScript directly. |

Run `check` in the directory with `tsonic.json`. The command takes no source file argument. Use `npx tsonic check mojo` to check only Mojo. Without a target key, the command runs every configured backend in order. For [Rust](../rust/build.md#build), reading a crate can run build scripts and macros. Here the command follows a relative import from the entry to a helper.

```json {file="tsonic.json" project="shop"}
{ "main": "src/main.ts", "targets": ["js", "mojo", "csharp", "rust"] }
```

```ts {file="stock.ts" project="shop"}
export function stock(): int32 { return 10; }
```

```ts {file="main.ts" project="shop"}
import { stock } from "./stock.ts";

export function main(): void {
    if (stock() < 1) {
        throw new Error("No stock");
    }
}
```

```sh {project="shop"}
npx tsonic check
```

Each backend reports its module count. The count includes source modules read from installed libraries. This check leaves the output folder alone. It does not run the application.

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
import { console } from "js:console";

export function main(): void {
    const quantity: int32 = 6;
    console.log(`${quantity} packs`);
}
```

## Choose how many findings to see

The default is 200. Use `--diagnostics` with a positive whole number to set a different maximum. Limiting the report does not make an invalid program pass.

```sh {project="limit"}
npx tsonic new
npx tsonic check --diagnostics 5
```

## Check a library

With no entry or selected host functions in the settings, `check` starts from every [public module](../modules/writing-libraries.md#keep-calculations-inside-the-library) available on the target. It follows their dependencies and checks every function in the selected modules, including unused functions. A source library is not emitted on its own. A check of the final application can therefore find a missing [native implementation](../modules/native-files.md) that the source-only check could not find.

```sh {project="packages"}
npx tsonic new --library prices
npx tsonic check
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
npx tsonic check && npx tsonic build && node out/js/start.mjs
```

For a native application, continue with the target’s build command only after `npx tsonic build` succeeds. See [building and running a program](build.md).

## Check a test build

Use `npx tsonic check --test` to check the configuration used by
`npx tsonic build --test`. To select a target, put its name first, as
in `npx tsonic check js --test`. This command runs no tests.
