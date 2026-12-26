---
title: "Export a function"
description: "Select a Tsonic function for a Mojo caller and find it in the manifest."
spec: ["lld/21-command.md", "lld/13-modules.md", "BOUNDARIES.md"]
---

## Write an exported function

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Compile the generated source with `mojo build`. |

Use a fresh folder with [the tools for Mojo](build.md). A library provides functions to another program. There is no starting function called `main`.

Save this file as `src/postage.ts`. It charges 75 cents per box and a single handling fee of 25 cents.

```ts sketch
export function charge(boxes: uint32): uint32 {
    return checked(boxes * 75 + 25);
}
```

## Select the function

In `tsonic.json`, omit the application entry and name the functions the host will call. The source declaration makes `charge` available to other Tsonic files. This table also selects it for the host.

```json
{
    "name": "postage",
    "targets": {
        "mojo": {
            "exports": { "src/postage.ts": ["charge"] }
        }
    }
}
```

## Build the library

Run the commands in the project folder after preparing the [platform dependencies](libraries.md).

```sh
npx tsonic check
npx tsonic build
```

Import the generated module from the output directory. A library has no application entry to start. Read `out/mojo/manifest.json` for the [host call](embedding.md). The `checked` calculation can fail, so the caller must handle overflow.
