# 7. Command, settings and installation

This is the contract for the planned backend. Its command is `tsonic-csharp`.
The shared [command](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md)
owns the arguments, project, diagnostics and replacement of output. The npm
distribution below follows the launcher proposal. Package contents and
minimum system versions still require a release check.

## 1. Installing and building

Use a project folder with npm. Install the launcher once and each backend
separately. Install the .NET 11 SDK and the native compiler, linker and
development libraries required for NativeAOT on the build machine separately.
On Linux x64 use a glibc system with the [NativeAOT prerequisites](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/) for that distribution.
For macOS use Apple silicon and the Xcode command line tools.

    dotnet new classlib -n app -o . -f net11.0 --no-restore

In app.csproj add the following line in PropertyGroup.

    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>

Add this group immediately before the closing Project tag.

    <ItemGroup>
      <Compile Include="src/**/*.cs" />
    </ItemGroup>

Class1.cs is outside that input set and can be removed. Keep the generated
output outside src. For a different source root, adjust the glob. Keep SDK
intermediates and dependencies outside it. Then run these commands.

    npm init -y
    npm install --save-dev tsonic @tsonic/csharp
    npx tsonic new
    dotnet restore app.csproj
    npx tsonic check
    npx tsonic build
    dotnet publish out/csharp/Tsonic.Program.csproj -c Release -o out/csharp/publish
    ./out/csharp/publish/Tsonic.Program

With several backends installed, use `npx tsonic new csharp`. Both `check` and `build`
compile a reached native C# library automatically if needed. They never
compile the generated program.
A project with no native files or package dependencies may omit the root
project and the restore. Direct framework imports use the SDK reference pack.
The SDK builds and publishes on the host. Cross-compilation is outside this plan.

The launcher checks **all** configured backends and their binaries before
starting the first one. It runs them in settings order, stops at the first
failure and preserves arguments, working folder, environment, status, signals
and standard streams. An earlier successful target keeps its output.
The direct backend accepts `new [--library NAME]`, `check [--diagnostics COUNT]`,
`build [--diagnostics COUNT]`, `--help` and `--version`. It never invokes
another backend. A build prints the next command with the actual output
path quoted. There is no `run` command.

## 2. Settings

A minimal application has `{ "main": "src/main.ts", "targets": ["csharp"] }`.
The equivalent object form below gives the project explicitly.

    {
      "main": "src/main.ts",
      "targets": { "csharp": { "project": "app.csproj", "output": "out/csharp" } }
    }

| Field in `targets.csharp` | Default | Rule |
| --- | --- | --- |
| `project` | The single root `.csproj` if present | Select a root library project by relative file name. Required with more than one. Reject a missing named file, path outside the root or wrong extension. |
| `exports` | None | Only without `main`. A nonempty object from source paths to nonempty lists of public function names. Reject duplicates. Call `plan.entry` once per selection. |
| `output` | Shared output, normally `out/csharp` | A folder inside the package. All output belongs to the shared command. |

    { "name": "geometry", "targets": { "csharp": {
        "exports": { "src/area.ts": ["area", "perimeter"] }
    } } }

Use the shared `source`, `files`, `native`, `ambient`, `internal`, `name` and
`main` fields. A source can be `src/text/render.ts`, its target form
`src/text/render.csharp.ts`, the [native file](06-libraries.md) `src/text/render.cs`
and its facts `src/text/render.rules.json` with the default patterns. Write
`./text/render` in an import. Only the shared compiler compares the common
header with the target file. `global.json` selects the SDK. Tsonic library versions belong
in package.json. Install them through npm on every target. Each native
project declares its own .NET dependencies and versions for NuGet. Use MSBuild properties for
platform options. No compiler switch grants trust to native code.

## 3. Target and phases

| File in `command/` | Owns |
| --- | --- |
| `main.ts` | Create one target per run. Hand words to shared `run`, return its status. |
| `target.ts` | Implement `Target` with name `csharp`, program `tsonic-csharp` and version, ending `.cs`. Route each phase and deliver emission to Output. |
| `manifest.ts` | Supply C# manifest fields with the shared command JSON functions. |
| `settings.ts` | `configure` uses shared `Fields` for project. The shared command reads exports, provides JSON writing and owns output. |
| `describe.ts` | Translate questions and metadata results into `Answer` operations. |
| `native.ts` | Inspect reached native inputs and run the SDK for a missing or stale library. |
| `Tsonic.Native.targets` | Record the inspected native build inputs and library identity under `obj/tsonic/`. Include this file with the compiler. |
| `links.ts` | Translate member and native file references into backend links by declaration id. |
| `build.ts` | Quote the SDK invocation from project kind and destination. |

Only `command` joins the reader and emitter. `input` transfers the owned byte
array to `InputBytes`. Shared `new` owns tsonic.json, tsconfig.json and
the initial source. No platform files or tool invocations during initialization.
Check and build diagnose a missing required native project with CSHARP_PROJECT
and the exact dotnet new command above. Show the missing property or Compile
item verbatim for the default project. Accept equivalent evaluated inputs.
Only the generated output project belongs to the backend.

1. The shared command reads npm dependencies and finds the installed
   source packages. Keep resolved instance paths. For every reached
   Tsonic library with native requirements, include its own SDK project
   by path. A library without platform requirements needs no SDK project.
2. `describe` reads the SDK, pack and assets once and answers platform
   names from installed metadata. No compiler invocation. A missing prerequisite for
   the whole question uses `answer.refuse`, including with no requested names.
   Preserve asset-read failures with their originating project for this diagnosis.
3. The shared compiler checks and closes the program. For an application
   or selected entries, `emit` asks for the reached native declarations. If
   a reached project has no current assembly, run exactly
   `dotnet build <project> -c Release --no-restore` once for that project,
   from its folder, before linking. Missing restore inputs give CSHARP_PROJECT
   with `dotnet restore <project>`. A failed C# build ends the command.
   Pass the SDK diagnostics through with file and line unchanged, once.
   The shared command owns the streams and failure status. This needs the
   proposed common tool-failure result. `Output.fail` denotes an internal
   error and cannot stand for invalid C# supplied by the user. Recheck inputs
   before using the assembly. Verify links and create the entire
   [project](01-output.md) in memory. Declare all input files read privately
   with `output.uses`. With no reached native project a program starts no tool.
4. `check` validates the same destination and drops the generated files.
   Only the native build can write its own intermediates and library or
   run MSBuild tasks, analyzers and source generators, even during `check`. A source-only
   library checks all its modules without emission. Its `build` exits 2.
   Otherwise `build` replaces the marked folder using shared staging and
   recovery. Never update selected files in place. A refusal leaves the old
   output intact. A later successful build replaces even `bin`, `obj` and
   `publish` inside it. Move a binary to be kept elsewhere.
5. For selected exports print `dotnet build out/csharp/Tsonic.Library.csproj -c Release`
   with the configured path. That build produces a managed library for a C#
   caller. Publish a native application at the consuming program.

## 4. Diagnostics

Shared errors keep their codes. Examples are SET01–03 for settings and
rule files, LINK07 for a missing provider or namespace, LINK08–09 for target
forms, LINK10 for a name omitted with a reason, EXTERNAL01–02 for missing or
inconsistent facts and KERNEL01–06 for device checks. A backend refusal has
one code, an actionable sentence and where available the written site and one
related offset in that source. Use `siteOf`, `output.refuseAt` and `output.relate` where needed, otherwise
`output.refuse`. Use the actual target file and one-based UTF-16 columns.
Report only the first target refusal in deterministic selection order.

| Code | Condition and remedy |
| --- | --- |
| CSHARP_VERSION | SDK, target framework, reference pack or host outside the validated combination. Print required and found versions and architecture. Select .NET 11 and a supported host. |
| CSHARP_PROJECT | Missing, stale or inconsistent restore or native build inputs, an ambiguous assembly identity or conflicting generated assembly name. Name the file and the restore, build or rename needed. |
| CSHARP_METADATA | Malformed or unreadable metadata structure, unresolved type forward or incompatible assembly graph. Name the assembly and the offending reference or row. Restore or rebuild the provider. |
| CSHARP_LINK | Missing native file, missing, duplicate or mismatched implementation, incompatible closed boundary type or callback. Name the required signature, supplier and disagreement. Correct the native declaration or supply a bridge. |
| CSHARP_EXPORT | Selected entry has no public C# form, requires an unrepresentable lifetime or collides with another public name. Name the selection and first offending path. Export a function with a representable signature. |
| CSHARP_LAYOUT | A closed value, extent or static block cannot fit the actual CLR or address-space limit even after allowed indirection. Print the computed size, limit and type. |
| CSHARP_KERNEL | The selected device backend cannot express a statically known kernel, for example a recursive call in WGSL. Show the use and limitation. Use a nonrecursive kernel or a supporting target. |
| CSHARP_UNSUPPORTED | Development only. Use shared `unsupported` for the first unfinished feature. No complete release permits this code. |

An unsupported request in an otherwise readable namespace gives a reason
through the reader. An absent GPU or feature is a discovery result or runtime
error. Neither is CSHARP_UNSUPPORTED. A changed reference detected during
SDK compilation is an MSBuild error at that later step. Compiler defects
use `output.fail`. The shared exit codes are 0 for success, 1 for findings,
2 for wrong use and 3 for system failure or compiler defect. Installation
errors are launcher errors before Tsonic checks source.

## 5. Distribution

The shared launcher's platform table selects `@tsonic/csharp-linux-x64`
(Linux x64, glibc) or `@tsonic/csharp-darwin-arm64` (macOS, Apple silicon).
Linux ARM64 is planned. Add it only after host validation and a new row in
the same table. No Intel macOS package. The package `@tsonic/csharp` names
exact matching versions in `optionalDependencies`. npm platform filters
`os`, `cpu` and on Linux `libc` select the archive. Each exports `./compiler`,
an executable with execute permission, and includes its runtime sources,
data, version, licenses and notices. No postinstall download.

Resolve the backend from the project and the binary from the backend, including
hoisted dependencies. No search of PATH for another compiler. Refuse a missing
backend with its npm install command, a missing binary with its package name
and `npm install --include=optional`, a version mismatch with both versions,
and an unsupported host with supported combinations. The standalone native
command finds data relative to its executable and needs no Node process.
An application has no dependency on the launcher or compiler installation.

The build first packages shared sources, private platform modules, reader,
emitter and command for a working host compiler. Build the same inputs again
with this target and publish the command with NativeAOT. The new command
must reproduce its generated C# project and diagnostics from the same
inputs. [Part 8](08-tests.md) defines comparison, packing and installation
checks. No native binary is claimed to exist here.
