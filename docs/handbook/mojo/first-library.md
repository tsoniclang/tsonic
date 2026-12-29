---
title: "Export a function"
description: "Select a Tsonic function for a Mojo caller and find it in the manifest."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md", "BOUNDARIES.md"]
---

## Write an exported function

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Compile the generated source with `mojo build`. |

Create a folder called `postage` with [the tools for Mojo](build.md). A library provides functions to another program. There is no starting function called `main`.

Save this file as `src/main.ts`. It charges 75 cents per box and a single handling fee of 25 cents.

The library also returns a record and provides a task for a price quote.

```ts {file="main.ts" target="mojo" result="compiles"}
import { add, multiply } from "common:checked";

export function charge(boxes: uint32): uint32 {
    return add(multiply(boxes, 75), 25);
}

export async function quote(boxes: uint32): Task<uint32> {
    return charge(boxes);
}

export type Row = { grams: uint32 };
export type Label = Row;

export function weigh(): Row {
    return { grams: 31 };
}
```

## Select the function

In `tsonic.json`, omit the application entry and name the functions the host will call. The source declaration makes `charge` available to other Tsonic files. The table makes all three functions callable from Mojo.

```json
{
    "name": "postage",
    "targets": {
        "mojo": {
            "exports": { "src/main.ts": ["charge", "quote", "weigh"] }
        }
    }
}
```

## Build the library

Run the commands in the project folder after preparing the [platform dependencies](libraries.md).

```sh
pixi run npx tsonic check
pixi run npx tsonic build
```

Open `out/mojo/manifest.json`. For a library `start` is null.
The `exports` table gives the module and symbol for each function.
In `types`, look for `Row` and its alias `Label`. The [Mojo caller](embedding.md)
imports those names and handles the failure from `charge`.
