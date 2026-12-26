---
title: "Libraries and native files"
description: "Use NuGet dependencies and C# implementations with Tsonic declarations. Keep the native library and generated application separate."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/09-concurrency.md"]
---

## Prepare the assembly

Put NuGet references in the project's `.csproj`. Restore them with `dotnet restore`. The project at the root contains the C# library. The generated application under `out/csharp` refers to it. Keep generated sources out of the library's input files.

For a framework namespace such as `System.IO`, the reader looks up public types like `File` in the .NET reference pack. A source package installed through NuGet provides its own `tsonic.json`. The compiler reads the restored dependency graph and metadata. Run the SDK steps yourself when a dependency changes.

## Implement a native function

A native implementation in `render.cs` belongs beside the [declarations](../modules/external.md) in `render.ts` and their rules in `render.rules.json`. Use `render.csharp.ts` for an implementation written in Tsonic specifically for this target.

```sh
dotnet restore app.csproj
npx tsonic check
npx tsonic build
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

Nullability comes from the signatures. Enable nullable metadata when building the library. The reader works from assembly metadata. After editing a C# file, run `check` or `build` again. Both commands invoke the SDK for the native library when needed. Its build steps can run during a check. Use the same assemblies and dependencies when [publishing the program](build.md#generate-the-application). Pass functions into the library when it needs to call the program.
