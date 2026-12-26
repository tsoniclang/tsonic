---
title: "Export a function"
description: "Select a Tsonic function for a C# caller and find it in generated C#."
spec: ["lld/21-command.md", "lld/13-modules.md", "BOUNDARIES.md"]
---

## Write an exported function

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Include the generated C# in your SDK project and run `dotnet build` or `dotnet publish`. |

Use [the tools for C#](build.md). In a fresh folder run `dotnet new classlib -n postage -o . -f net11.0`. Remove the sample `Class1.cs`. Use the same properties and npm exclusion as in the application example. Omit `PublishAot` for this managed library. A library provides functions to another program. There is no starting function called `main`.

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
        "csharp": {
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

Build the managed library with `dotnet build postage.csproj -c Release`. Find the public type and method in the generated C# for the [host call](embedding.md). Publish the consuming application for native deployment.
