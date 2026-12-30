# Tsonic C# target

This backend generates C# for a .NET 11 SDK project that you own.
See [coverage](design/coverage.md) for supported language features
and refusals. The private source package here is separate from the
launcher and the host binaries.

## Worker jobs

Use a dedicated thread when the caller needs a synchronous join.
Use the CLR pool when the caller can await a task.

```ts
import { spawn, pooled } from "common:threads";

export async function main(): Task<void> {
    const worker = spawn<int32>(() => 21);
    const answer = move(worker).join();
    if (await pooled<int32>(() => answer * 2) !== 42) {
        throw new Error("answer");
    }
}
```

Both starts take one job. The compiler checks that its captures and
result can cross threads. A join consumes its handle. The worker
continues if the handle is dropped without a join.

## Build an application

Start in a Tsonic application with the matching launcher and C# backend
installed. See the [C# setup guide](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/csharp/build.md) and the
[four targets in Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use). The C# target supports unfilled
storage, CPU vectors and pointers. It rejects GPU imports.

Use SDK `11.0.100`, reference pack `11.0.0` and a `net11.0` executable
project without the template `Program.cs`. The compiler checks the SDK
and reference pack through MSBuild even for programs without imports.
Set these properties and exclude package sources from SDK compilation.

```xml
<PropertyGroup>
  <Features>$(Features);runtime-async=on</Features>
</PropertyGroup>
<ItemGroup>
  <Compile Remove="node_modules/**/*.cs" />
</ItemGroup>
```

To disable the optional SDK analyzers in a starter project, set
`EnableTrimAnalyzer`, `EnableAotAnalyzer` and `EnableSingleFileAnalyzer`
to `false` in the property group.

Install Tsonic libraries through npm. Use `@tsonic/node-native` for
`node:` and `@tsonic/globals-native` for `js:`. Both supply Tsonic source.
Add an SDK reference only for a provider that supplies its own .NET
project. Restore NuGet dependencies before checking.

```sh
dotnet restore
npx tsonic check csharp
npx tsonic build csharp
```

Run the `dotnet build` command that the build prints. It names
`out/csharp/Tsonic.targets` when the program needs code that the SDK
compiles apart from the project. Then start the program.

```sh
dotnet run -c Release --no-build
```

The default output includes `out/csharp/generated/Start.cs` with
`Tsonic.Generated.Start.Main`, the manifest and selected runtime sources.
A library emits `Exports.cs` instead. For native publication install the
host compiler and linker and follow the [host instructions](design/hld/07-command.md).
Use Linux x64 or Apple silicon for the initial host packages.

## Reference

- [High-level design](design/HLD.md) and [low-level design by subject](design/HLD.md#2-direction-and-owners)
- [Command, settings and installation](design/hld/07-command.md)
- [Native C# files](design/hld/06-libraries.md) and [SDK output](design/hld/01-output.md)
- [C# target scope](design/hld/09-kernels.md)
- [Shared specification coverage](design/coverage.md) and [decisions](docs/decisions.md)
- [Remaining checks](docs/work.md) and [tests and self-build](design/hld/08-tests.md)
- [Trial measurements and limits](design/measurements.md)

Tsonic owns native storage for lists, text and objects.
