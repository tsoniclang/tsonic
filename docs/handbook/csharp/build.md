---
title: "Install and build"
description: "Generate C# in a .NET 11 project, run the application and publish a native executable."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md", "../../compilers/shared/design/HLD.md"]
---

## Setup

Use matching 0.3.0 versions of the launcher, backend and host compiler.

### 1. Platform

The C# compiler requires Linux x64 with glibc 2.38 or later, or macOS 14.0
or later on Apple silicon. Use Node 26.13.1 or a later Node 26 release for the
launcher. On a Mac install arm64 tools and run npm in a native terminal.
Check `node -p process.arch` for `arm64` before installing packages.
Use an arm64 SDK on the Mac. Install the Xcode command line tools
before publishing a native executable.

Follow the [installation guide](../start/install.md) and install the
[.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0).
Use SDK `11.0.100`, target framework `net11.0` and reference pack
`11.0.0`. Tsonic queries MSBuild for these versions even for a program
without imports. Run `dotnet --version` in the project directory to
check which SDK a `global.json` file selects.

For a native executable install the [Native AOT prerequisites](https://learn.microsoft.com/dotnet/core/deploying/native-aot/)
for that host. For a managed library start with [Export a function](first-library.md).

For a new application, run these commands in an empty folder.

```sh
dotnet new console -n app -o . -f net11.0
```

Remove the template `Program.cs`. The generated program supplies `Main`.
Keep one `.csproj` at the package root. In an existing project keep
your project file and remove any other entry point.

Add the following before `</Project>` in `app.csproj`. The SDK includes
C# files below the project folder by default. Keep that behaviour for
`src` and `out/csharp`, but exclude the dependencies in `node_modules`.
The `Features` line turns on the asynchronous methods of the .NET 11
runtime, which generated code uses. The project does not need
`AllowUnsafeBlocks`.

```xml
<PropertyGroup>
  <EnableTrimAnalyzer>false</EnableTrimAnalyzer>
  <EnableAotAnalyzer>false</EnableAotAnalyzer>
  <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>
  <Features>$(Features);runtime-async=on</Features>
</PropertyGroup>
<ItemGroup>
  <Compile Remove="node_modules/**/*.cs" />
</ItemGroup>
```

The first three settings are optional. They skip repeated analyzer work
during compilation. Native publication still checks the generated code.
The settings apply to your handwritten C# too. Leave those analyzers
enabled if you want earlier diagnostics.

### 2. Tsonic

Skip `npm init` if the folder already has a `package.json`.
Keep optional dependencies enabled so npm can select the compiler
for the build host.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/csharp
npm install @tsonic/common
npx tsonic new csharp
```

`new` writes `src/main.ts`, `tsonic.json` and `tsconfig.json`. To
[add C# to an existing Tsonic project](../command-line/new.md#keep-existing-files),
add `"csharp"` to `targets`. Run `npx tsonic help csharp` to see the
setup instructions again. The settings also [turn on the common library](../start/install.md#turn-on-the-common-library).

## Build

### 1. Tsonic writes the files

The starter program has an empty `main`. Keep it for the first build.
If you use a [library with its own .NET project](libraries.md), add the
reference before restoring.

```sh
dotnet restore
npx tsonic check
npx tsonic build
```

`new` wrote the entry, the target and the two entries for the common library
into `tsonic.json`.
`build` writes `out/csharp/manifest.json`, C# source under `generated`
and the runtime source needed by the program under `runtime`.
The manifest’s `start` points to `generated/Start.cs`. Each source module
has a C# file under `generated/<package>/` with its source folders and
name. For example, `src/orders/lines.ts` produces `src/orders/lines.cs`
under the package folder. It contains the module’s types and a static
class named after the file for its functions. C# keywords use `@` and
conflicting names get a suffix. Compile all the generated files together,
including the support files listed in the manifest.
The command prints the SDK build command and stops.

Some operations need code that the SDK compiles apart from your project,
for example memory without initial values or a native file with `unsafe`.
The build then also writes `out/csharp/Tsonic.targets`, and the printed
command passes that file to MSBuild. Always use the printed command.

### 2. The platform builds them

For the empty application the printed command is the first line below.

```sh
dotnet build -c Release
dotnet run -c Release --no-build
```

The empty application exits without printing anything. After editing
Tsonic source, run the Tsonic build again before the SDK build.

## Publish a native executable

For Native AOT, add `<PublishAot>true</PublishAot>` inside the project’s
`PropertyGroup`. Restore again, build the Tsonic files and publish on
the intended host. For the project named `app`, run the result as follows.

```sh
dotnet restore
npx tsonic build
dotnet publish -c Release -o publish
./publish/app
```

If the printed build command has a `-p:` option, pass the same option to
`dotnet publish`.

## Keep output separate

Keep the SDK project and files you maintain outside the generated folder.
Each successful Tsonic build replaces that folder. If you change the
[output setting](../modules/settings.md#set-the-entry-and-the-output-folder),
check that the SDK compiles the new folder exactly once. Exclude a stale
copy under the old path. Run `dotnet build` and `dotnet publish` against
the SDK project at the root.

## Local files

Keep the project manifest and lock files. Add these directories to your existing `.gitignore` if needed.

```text
/node_modules/
/out/
/bin/
/obj/
```
