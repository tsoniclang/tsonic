---
title: "Libraries and native files"
description: "Use NuGet dependencies and C# implementations with Tsonic declarations. Compile local and generated sources in one SDK project."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/09-concurrency.md"]
---

## Prepare the assembly

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Include the generated C# in your SDK project and run `dotnet build` or `dotnet publish`. |

Use NuGet for .NET dependencies. The SDK compiles your local C# files and generated C# in one project. For a framework namespace such as `System.IO`, the reader looks up public types in the .NET reference pack.

Install Tsonic providers through npm. For a native provider add its project reference and restore it before checking.

```sh
npm install @tsonic/node-csharp
dotnet add reference node_modules/@tsonic/node-csharp/node-csharp.csproj
dotnet restore
```

## Implement a native function

A native implementation in `render.cs` belongs beside the [declarations](../modules/external.md) in `render.ts` and their rules in `render.rules.json`. Use `render.csharp.ts` for an implementation written in Tsonic specifically for this target.

```sh
npx tsonic check
npx tsonic build
dotnet build -c Release
```

For example, declare `export declare function width(value: string): uint32;` in `src/text/render.ts`. Its C# file `src/text/render.cs` uses a public static class in the global namespace. The class name comes from the logical module path, with the slash replaced by an underscore.

```csharp
public static class text_render
{
    public static uint width(string value) => (uint)value.Length;
}
```

This counts UTF-16 units. In `src/text/render.rules.json` state that the method keeps no reference and cannot fail.

```json
{
    "width": {
        "thread": "any", "requires": "nothing", "fails": false,
        "inputs": [{ "keeps": false, "escapes": "no" }]
    }
}
```

Nullability comes from the signatures. Enable nullable metadata when building the library. The reader works from assembly metadata. Local source needs no prebuilt assembly. The SDK checks it when you compile the generated files. A missing or stale imported assembly produces a diagnostic with the command to run. Use the same assemblies and dependencies when [publishing the program](build.md#generate-the-application). Pass functions into the library when it needs to call the program.
