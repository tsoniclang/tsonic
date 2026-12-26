---
title: "Install and build"
description: "Generate C# source for .NET and publish an application with Native AOT."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/24-native-targets.md"]
---

## Setup

This target is under development. Its backend is outside the 0.3.0 npm release. The commands below assume access to the development package.

### 1. Platform

Install the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0) and the [Native AOT prerequisites](https://learn.microsoft.com/dotnet/core/deploying/native-aot/). In an empty folder use [dotnet new](https://learn.microsoft.com/dotnet/core/tools/dotnet-new) to create the project that compiles the generated files. For an existing application keep its SDK project.

```sh
dotnet new console -n app -o . -f net11.0
```

Remove the template `Program.cs` so only the generated `Main` remains. The SDK includes local `src` and generated `out/csharp` by default. Exclude npm dependencies so the SDK does not compile provider sources twice. In `app.csproj` add this block before the closing `Project` tag.

```xml
<PropertyGroup>
  <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
  <Features>$(Features);runtime-async=on</Features>
</PropertyGroup>
<ItemGroup>
  <Compile Remove="node_modules/**/*.cs" />
</ItemGroup>
```

For native publication add `<PublishAot>true</PublishAot>` inside `PropertyGroup`. For [native packages](libraries.md) add the required project references and restore them before checking.

### 2. Tsonic

Use `npx tsonic help csharp` after installation to print the setup steps and the address of this page.

Skip `npm init` if you have a `package.json`. The JSON package is optional. The command `new` writes only `tsonic.json`, `src/main.ts` and `tsconfig.json`.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/csharp
npm install @tsonic/json
npx tsonic new csharp
```

To [add a second target](../command-line/new.md#keep-existing-files), keep your source and add `"csharp"` to `targets`.

## Build

### 1. Tsonic writes the files

```sh
npx tsonic check
npx tsonic build
```

Tsonic writes C# sources in `out/csharp`, prints the next command and stops. It writes no SDK project and passes no options to the SDK.

### 2. The platform builds them

```sh
dotnet build -c Release
dotnet run -c Release --no-build
```

For a native executable, build and publish on the intended host.

```sh
dotnet publish -c Release -o publish
./publish/app
```

## Choose a project

Use a console project for a program and a [class library](first-library.md) for selected exports. Keep the project file outside Tsonic's output folder.

## Keep output separate

The common [output setting](../modules/settings.md#set-the-entry-and-the-output-folder) can move the generated project. Pass its new directory to `dotnet publish`. Keep the files you maintain outside that directory. The next successful Tsonic build replaces the entire directory.
