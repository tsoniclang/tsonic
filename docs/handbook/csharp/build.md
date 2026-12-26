---
title: "Install and build"
description: "Generate C# source for .NET and publish an application with Native AOT."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/24-native-targets.md"]
---

## Install the tools

Use the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0) and the [Native AOT prerequisites](https://learn.microsoft.com/dotnet/core/deploying/native-aot/) for the build host. Install the [Tsonic command](../start/install.md) and the backend separately from the SDK.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/csharp
npx tsonic new
```

With several backends installed, use `npx tsonic new csharp`. The target key is `csharp`. For a program starting in `src/main.ts` the settings are as follows.

```json
{ "main": "src/main.ts", "targets": ["csharp"] }
```

## Generate the application

Restore the project's NuGet dependencies first. For [native C# files](libraries.md), both `check` and `build` build the root library as needed to read its metadata.

```sh
dotnet restore app.csproj
npx tsonic check
npx tsonic build
dotnet publish out/csharp/Tsonic.Program.csproj -c Release \
    -o out/csharp/publish
./out/csharp/publish/Tsonic.Program
```

The Tsonic build writes the SDK project, `manifest.json`, C# sources under `generated` and the required runtime sources under `runtime` in `out/csharp`. The .NET SDK builds the executable. Publish on the host where you intend to run it. The next successful Tsonic build replaces even the publish directory under `out/csharp`. Copy the executable elsewhere to keep it.

## Choose a project

`new` creates a library project named `app.csproj`. Select it explicitly if several projects share the root. A project with no native files and no package dependencies can omit both the root project and the restore.

```json
{
    "main": "src/main.ts",
    "targets": {
        "csharp": {
            "project": "app.csproj",
            "output": "out/csharp"
        }
    }
}
```

To [call selected functions](first-library.md) from C#, omit `main` and name the functions under `exports`.

## Keep output separate

The common [output setting](../modules/settings.md#set-the-entry-and-the-output-folder) can move the generated project. Pass its new directory to `dotnet publish`. Keep the files you maintain outside that directory. The next successful Tsonic build replaces the entire directory.
