# 7. Command

The public command is `tsonic`. The launcher selects the C# backend
with `tsonic build csharp` or the project's targets. `tsonic-csharp` is its native executable.
The shared [command](../../../../cli/command/design/21-command.md)
owns the arguments, project, diagnostics and replacement of output. The npm
distribution below uses its host table. Package contents and
minimum system versions still require a release check.

Report target-specific input paths to the [shared writer](../../../../cli/command/design/21-command.md#7-writing-the-output).
Its single ordered set includes every installation path and the resolved
package folder, even when several paths identify the same installation.

## 1. Files

| File in `command/` | Owns |
| --- | --- |
| `main.ts` | Create one target per run. Hand words to shared `run`, return its status. |
| `target.ts` | Implement `Target` with name `csharp`, program `tsonic-csharp` and version, source ending `.cs`. Route each phase and deliver emission to Output. |
| `manifest.ts` | Supply C# manifest fields with the shared command JSON functions. |
| `settings.ts` | Read requested public names. No .NET options. |
| `describe.ts` | Translate questions and metadata results into `Answer` operations. |
| `links.ts` | Publish assembly descriptions, omissions and their metadata to Answer. |
| `native.ts` | Bind the selected native source and transfer assembly spellings and conversions. |
| `providers.ts` | Own SDK evaluations, project references, package paths and supplier identities. |
| `inspection.ts` | Take the report about the C# sources from the store, or start the inspector on a miss. |
| `source.ts`, `images.ts`, `raw.ts` | Resolve source input, inspected images and the isolated raw compilation of explicit operations. |
| `setup.ts` | Supply the XML block and https://tsonic.org/handbook/csharp/build/ for `new csharp`, `help csharp` and project findings. |
| `build.ts` | Print the next command as text. |

Only `command` joins the reader and emitter. `input` transfers the owned byte
array to `InputBytes`. Shared `new` owns tsonic.json, tsconfig.json and
the initial source. No platform files or tool invocations during initialization.

## 2. Settings

A minimal application has `{ "main": "src/main.ts", "targets": ["csharp"] }`.
The equivalent object form below gives the output explicitly.

    {
      "main": "src/main.ts",
      "targets": { "csharp": { "output": "out/csharp" } }
    }

| Field in `targets.csharp` | Default | Rule |
| --- | --- | --- |
| `exports` | None | Only without `main`. A nonempty object maps source paths to nonempty public function lists. Give shared selection the requests once in order. It checks duplicates. |
| `output` | Shared output, normally `out/csharp` | A folder inside the package. All output belongs to the shared command. |

    { "name": "geometry", "targets": { "csharp": {
        "exports": { "src/area.ts": ["area", "perimeter"] }
    } } }

Use shared `source`, `files`, `autoImport`, `internal`, `name` and `main`.
Import `./text/render` for a Tsonic source with a possible
`render.csharp.ts` selection. Import `./text/render.cs` for an
[explicit native source](06-libraries.md#8-common-step).
Only the shared compiler compares the common
header with the target file. `global.json` selects the SDK. Tsonic library versions belong
in package.json. Install them through npm on every target. Each native
project declares its own .NET dependencies and versions for NuGet. Use MSBuild properties for
platform options. No compiler switch grants trust to native code.

Each provider project selects runtime assets by the program RID and copies them beside the program on build and publish, including NativeAOT. A program using both packages gets one copy of an identical shared asset. Users install no separate DNS or HTTP/2 library.

## 3. New packages

The command target name is `csharp`. Shared part 21 §§8 and 12 own
editor paths. Read the import names of compatible direct installations
in order. Resolve declarations before source, then include the wildcard
fallback. With no installed library this fallback is the only path.
Staging selects runtime.platform. The target supplies no package suffix.

Use a project folder with npm. Install the launcher once and each backend
separately. Install the .NET 11 SDK and the native compiler, linker and
development libraries required for NativeAOT on the build machine separately.
On Linux x64 use a glibc system with the [NativeAOT prerequisites](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/) for that distribution.
For macOS use Apple silicon and the Xcode command line tools.

    dotnet new console -n app -o . -f net11.0
    npm init -y
    npm install --save-dev tsonic @tsonic/csharp
    npm install @tsonic/common

Remove the template Program.cs to leave only the generated Main.
Add this block before the closing Project tag in app.csproj. The SDK
includes src and out/csharp by default. Exclude npm dependencies to
avoid compiling provider source and generated intermediates twice.

    <PropertyGroup>
      <!-- Generated code is checked at native publication. -->
      <EnableTrimAnalyzer>false</EnableTrimAnalyzer>
      <EnableAotAnalyzer>false</EnableAotAnalyzer>
      <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>
      <Features>$(Features);runtime-async=on</Features>
    </PropertyGroup>
    <ItemGroup>
      <Compile Remove="node_modules/**/*.cs" />
    </ItemGroup>

The three analyzer settings avoid repeating reflection analysis during
compilation. They apply to the whole new project, including handwritten
files. Keep these analyzers enabled if you need their early diagnostics.
The command never changes an existing SDK project or requires these settings.
For native publication add `<PublishAot>true</PublishAot>` in PropertyGroup.
For CLR imports restore dependencies first. Build ordinary referenced projects
in Release as described in section 4.

Then set up Tsonic and emit source.

    npm init -y
    npm install --save-dev tsonic @tsonic/csharp
    npx tsonic new
    npx tsonic check
    npx tsonic build

With several backends installed use `npx tsonic new csharp`. The user
then compiles and runs the application separately.

    dotnet build -c Release -p:CustomAfterMicrosoftCommonTargets=out/csharp/Tsonic.targets
    dotnet run -c Release --no-build

The first line is the one that `build` prints. It names `Tsonic.targets`
only if this file was written, otherwise it is `dotnet build -c Release`.

For a native executable use `dotnet publish -c Release -o publish` and
run `./publish/app`. For C# callers use `dotnet new classlib -n app -o . -f net11.0`,
remove Class1.cs, use the same properties and exclusion, select exports
and run the printed `dotnet build` line. No Main is emitted for that case.

Install @tsonic/node-native for node: and @tsonic/globals-native for js:.
Both supply Tsonic source. Resolve common, platform-csharp and the generated
service through the installed packages. None adds an SDK project reference.

The SDK builds and publishes on the host. Cross-compilation is outside this plan.

The launcher checks **all** configured backends and their binaries before
starting the first one. It runs them in settings order, stops at the first
failure and preserves arguments, working folder, environment, status, signals
and standard streams. An earlier successful target keeps its output.
The direct backend accepts `new [--library NAME]`, `check [--test] [--diagnostics COUNT]`,
`build [--test] [--diagnostics COUNT]`, `--help` and `--version`. It never invokes
another backend. A build prints the next command as text. There is no `run` command.

## 4. Check and build

Use one root SDK project. For a known missing requirement report
CSHARP_PROJECT once with all missing XML lines or the corrective command. Use the
installed SDK to read the framework, Features and Compile
items in one evaluation. Accept inherited settings. Refuse a Compile item
under the application’s node_modules with its full path and the removal
line. Inspect explicit native source imports with the SDK during
description. Bind the resulting assembly symbols during emission.
Filter prior output before resolving Compile paths. An explicit generated/Start.cs
does not exist before the first build.
Never run build targets or infer evaluated values from raw XML.
Generated code has no AllowUnsafeBlocks requirement. A provider project
owns any such switch for its native implementation. Never enable it in
a caller to accommodate generated storage or a library dependency.

1. Resolve Tsonic sources before CLR namespaces. For a reached native
   provider require its ProjectReference by path as in part 6.
   Never add or modify it. For `import { f } from "p"` bind `P.F()`
   only to the provider of the selected instance of p.
2. Evaluate the SDK and target framework once per check or build, including
   projects without imports. For a source-only library inspect the framework
   even on an empty question. No emit or restore. Both describe and emit
   use the same setup remedies. A missing provider project reference is
   CSHARP_PROJECT with both the reference and restore commands.
   The installed driver imports CLR types, even when the user's source
   has no imports. Require its restored graph in both commands.
   For assembly imports `describe` reads the pack and assets and answers platform
   names from installed metadata. No compilation. A missing prerequisite for
   the whole question uses `answer.refuse`, including with no requested names.
   Preserve asset-read failures with their originating project for this diagnosis.
3. Give [part 1](01-output.md) Program and the ordered choices. Use its
   selection for links and files. For `export {f as g}` only g needs a CLR entry.
   Tell `output.uses` every project, import named by the SDK, Compile file
   read and assembly opened, even if no type from it was selected. Keep each
   original path before deduplication by physical file. The pinned SDK can
   return only the newest import in MSBuildAllProjects, so an older import
   can be absent from this check.
4. `check` validates the same destination and drops the generated files.
   A source-only
   library checks all its modules without emission. Its `build` exits 2.
   Otherwise `build` replaces the marked folder using shared staging and
   recovery. Never update selected files in place. A refusal leaves the old
   output intact. The entire folder belongs to Tsonic. Keep hand-written inputs elsewhere.
   A later successful build replaces even `bin`, `obj` and
   `publish` inside it. Move a binary to be kept elsewhere.
5. Print the `dotnet build` line as text. Use the SDK only for evaluation
   and declaration inspection. Write no project and no props file. If the
   output needs the isolated raw storage unit described below, an asset,
   or CS8981 for preserved names, write
   `Tsonic.targets` into the output folder and add
   `-p:CustomAfterMicrosoftCommonTargets=<output>/Tsonic.targets` to the line.

### Existing inputs and SDK evaluation

Evaluate project configuration only on trusted projects, imports and SDKs.
Reading existing PE bytes is passive. Evaluating a project can execute
imported logic. Producing metadata can run third-party code. An offline
cache supplies no isolation. For properties and items, MSBuild runs only
`PrepareProjectReferences` and `AddImplicitDefineConstants` as inspection
targets. They select project frameworks and symbols without a build.
Imported hooks may run. Skip package asset resolution. Never refresh input data. Local C# compiles alongside
the generated sources. Never ask for a prior assembly for those sources.

Before accepting package assets, compare only project-declared PackageReference
names and version requirements with the selected framework's restore record.
Exclude SDK additions from this comparison in both hosts. For example,
`PublishAot` restores Microsoft.DotNet.ILCompiler and Microsoft.NET.ILLink.Tasks
with `autoReferenced: true` even in a project with no PackageReference.
Keep the full graph for compile and runtime assets.
Compare numeric components without leading zeroes and ignore build metadata after `+`.
Reject additions, removals or changed requirements. For example, changing
P from 1.0.0 to 2.0.0 invalidates the record even if P still has a DLL.
NuGet alone resolves the graph. Do not compare with a selected transitive version.
For missing or stale restore data name the affected assets file and
`dotnet restore <project>`. For a missing or stale imported project
assembly name it and `dotnet build <provider.csproj> -c Release`.
For a CLR namespace question include ordinary project references from the
application's restored graph. Use the SDK-selected framework and Release
TargetPath for each referenced project, once per project and framework.
Read the image as metadata only. A missing image or one older than the
project, its evaluated imports or Compile inputs needs that build command.
For example a reference to Lib.csproj supplies `import { Tools } from "Lib"`
from its current Release image even when the assembly name is different.
With `DisableTransitiveProjectReferences`, explicitly reference each project whose types the application names.
Keep the local project and native npm suppliers of Tsonic sources out of
this image requirement. Their declarations bind to source as in part 6.
For a missing package asset restore the consuming project. Never bind a
stale signature or substitute another assembly with the same simple name.

Regenerate after changing project inputs. For example, after replacing
an assembly behind `File.ReadAllText(path)`, check and generate again.
MSBuild evaluates the project in every command. The report of
`inspection/Fields.dll` about the C# sources comes from the store of
[Reusing native inspection documents](../../../shared/design/hld/writers.md#reusing-native-inspection-documents)
while its inputs are the same. The request names all files that the
inspector reads. Of an evaluation it has only the properties and the
`Using` items that the inspector reads. Other items have the access times of
files and the generated files, which would change the question alone.

The SDK consumes the user's project directly. The module contract requires
a record of the checked inputs in the manifest.

### Isolated raw storage projection

Create this target only for selected raw primitives of [part 10](10-target-access.md#approval-boundary),
selected typed pointer bridges or the explicit sources of part 6 §21.
Use the existing Tsonic.targets even when no package image is required.
The SDK imports it into referenced projects too. Apply every item group and the storage target only when MSBuildProjectFullPath matches the selected project. Resolve its name relative to the targets file so the output can move with the project.
Verify each input against its inspected or emitted SHA-256 before
compiling. Use the SDK Csc task with no default response file and unsafe
support only on that task. A generated-only unit uses platform references.
Native inputs use the restored compile references, implicit usings and
evaluated C# settings from inspection. Reference the result locally.
Keep all ordinary application, runtime and provider inputs under their
own settings. Do not set a project-wide unsafe switch. Verify an
unimported unsafe file and a changed input are rejected before running.
Exercise an ordinary application without this target.

## 5. Manifest

Use part 1’s manifest, including `types`. Each export’s `executor` replaces
`manifest.host`. The CLR caller owns executor entry and close.
Give the framework and `runtimeId`
(empty for a portable build) once. Sort `references` by origin, role, identity
and digest. Use the pack, package or project identity from the selected
graph. Reuse each image's metadata and SHA-256 across roles. For example
`{"origin":"package/Probe.Calls/1.0.0","role":"compile","identity":"Probe,1.0.0.0,,","digest":"…"}`
uses a shortened digest here. Write all 64 hexadecimal digits.
For linked Compile items record the project-relative source path, including
`../` segments. Use the physical file for inspection and output protection.
Compile references and requirements use the framework graph. Runtime uses framework/runtimeId when selected,
otherwise the framework graph. Require restore if either is absent. Include forwards, packs and selected dependencies.
Resolve assets within their owners. Local source remains an SDK input.

## 6. How the command is built

The shared host table uses `@tsonic/csharp-linux-x64` (Linux x64, glibc)
and `@tsonic/csharp-darwin-arm64` (macOS, Apple silicon). The 0.3.0
NativeAOT commands require glibc 2.38 and macOS 14.0 respectively.
Recheck the ELF versioned symbols and Mach-O `LC_BUILD_VERSION` at
packaging under shared part 21. The launcher's Node minimum alone
does not establish that the C# command can run.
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
must reproduce its generated C# sources and diagnostics from the same
inputs. [Part 8](08-tests.md) defines comparison, packing and installation
checks. The shared launcher already selects Linux x64 and macOS on Apple silicon.
The C# packages still need self-build and validation on each host.
See the [compiler build plan](../../../../docs/guide/rebuild.md).

The Node entry of `@tsonic/csharp` provides the shared
[inspection interface](../../../shared/design/hld/interface.md#host-binding).
Build it with `node build/build.mjs build --package` as part of the package
build. Use the shared package builder and its checked frontend only. The
entry needs neither a .NET installation nor the command's development
providers. Emit the declarations and binding in `dist`. Keep the maintainer
command and the case adapter in their private build directories. They do
not contribute additional exports to this package entry.

Run `node build/native-command.mjs BOOTSTRAP NODE_NATIVE FRESH_DIRECTORY`
with an absolute bootstrap entry and the real node provider. This maintainer
script prepares the SDK inspector once. It emits into three fresh
projects, compares the full output trees and invokes the SDK separately
for each generation. `build/bootstrap.mjs` supplies the bootstrap input.
Check module identities and image origins against the selected references.
At preparation, build/target.mjs compiles inspection/Fields.cs with
the pinned SDK and reference pack to portable inspection/Fields.dll.
Ship that file in the runtime. Both command hosts run it with the SDK's
Roslyn dependencies and configuration. Check and build never compile
the inspector. For a missing inspector name the expected file and the
remedy. Generate no temporary project or executable at the user's site.
The application command queries MSBuild for project properties. It never
restores, compiles or publishes the application. The native installation has
`bin/tsonic-csharp` and `share/tsonic-csharp/{runtime,version}`.

Run `node build/notices.mjs GENERATION INSTALL` on the same host, using
the project that produced the executable. The script reads the SDK and
restored runtime, NativeAOT and platform ILCompiler packs recorded in
`GENERATION/obj/project.assets.json`. It writes the combined LICENSE and
NOTICE-dotnet.txt into INSTALL. Identical texts appear once under all
their source names. The list includes the SDK and components that
trimming may omit. The packer adds the shared compiler's separate
NOTICE-frontend.md from its source tree.

Use `node build/binaries.mjs INSTALL INSTALL FRESH_DIRECTORY` with the
shared launcher checkout, matching versions, the combined LICENSE and
NOTICE-dotnet.txt for the linked distribution. The script stages the two
local archives with the shared release functions. Publication is separate.
The draft backend version, provider availability and host-specific notices
are release prerequisites.

### Editor files in the installation

Follow [command part 21, section 8](../../../../cli/command/design/21-command.md).
The `tsonic` launcher ships `types/index.d.ts`. The shared command selects
`types: ["tsonic"]`, no ambient standard library, no emit, bundler resolution
and `moduleSuffixes: [".csharp", ""]`. Keep an existing
tsconfig.json unchanged on `new`. Add the preceding types, noLib,
noEmit, moduleResolution and moduleSuffixes settings manually if absent. Map `node:*`, `js:*`
and package subpaths to installed declarations and the specified
source fallbacks. No ambient catch-all.

At package time the shared `tools/release/src/editor.mjs` translates an in-memory
copy of each library's `src` into `types`. Keep suffixes, re-exports,
generic parameters, visibility and optional and rest inputs. Turn overload
bodies into signatures first and omit origin arguments from access types.
Include the types entry and declaration tree in the npm archive. Fail
packaging on missing or malformed declarations. TypeScript belongs only
to package preparation. Check an installed project including imports and
subpaths. Compare the handbook's complete examples separately from intended
diagnostics and fragments. The language checker owns all semantic judgments.

### Private compiler platform

The two command source sets use the same shared inventory and logical
module names. Both import the ordinary collection and text operations from
`common:prelude`. Array methods belong to the language. Compiler run counts
belong to their published pools. The bootstrap uses the shared declarations
and JavaScript provider. For a native host, place every source from selfBuildSources("utf16")
once at the shared path. Use its text, units, IEEE, formatting and Wide
bodies. Supply frontend/platform/bitcast.ts with four ordinary calls
to BitConverter. Place host/backend/assets.ts beside assets.cs. Its explicit
relative path resolves to that file in the checkout and the catalog. Preserve numeric bits and reject any duplicate path.
Use AppContext.BaseDirectory and System.IO for assets and the version.
The JavaScript bootstrap retains its own distinct host sources.

Use the existing SDK image and process reader through checked public
methods. Convert CLR arrays at its boundary. Pass only complete inputs,
preserve order and do not convert a borrowed buffer to a writable alias.
Check signed and unsigned extension, negative zero, a single subnormal,
and a byte array on both sides of the reader.

Use the selected language inputs and ordinary package operations for
portable code. Text offsets in source coordinates are UTF-16 units.
Use the shared Wide code for whole-number operations. BitConverter supplies
the IEEE payloads. Numbers in the generated program still use the target
rules in part 2. The native reader uses System.Text.Json only for package
metadata and SDK restore files. Runtime assets and version live beside the
command. The compiler has no dependency on the working directory for them.

## 7. Tests

### Preparing and checking a command

For the JavaScript bootstrap, set `TSONIC_CSHARP_RUNTIME` to a prepared
runtime tree including the SDK inspector. Resolve a relative
override once from the command working directory. Without it the development
command reads the source runtime and refuses operations needing a missing reader. Check the native source set separately with
`node build/build.mjs check --platform` with TSONIC_CSHARP_COMMAND
pointing at the built bootstrap. Assemble and restore the command
project and check its actual catalog through the C# target. Resolve
the installed backend beside node-native or use TSONIC_CSHARP_WRAPPER
for its package folder. Its real installation owns its dependencies. Generation comparison must still check every source and the
manifest, and the common cases must compare diagnostics.

Set `TSONIC_CSHARP_INSTALL` to a fresh native installation for the
installed-command case. Use the actual restored framework and runtime packs
for notices on each host. Check the compiler executable's native dependencies
on a clean host before shipping it. Copying the runtime source tree does
not install a provider's native library for the compiler or the user.

Stage the same source packages for the command. TSONIC_SERVICE selects a
generated service directory for a workspace build. Check the identity
and license of each package in the generation. Package only the selected
runtime assets and notices admitted by HLD §9. Inspect the actual
dependency closure and run the installed command away from the SDK
publish directory. Never rely on an unlisted native dependency.

## Diagnostics

Shared errors keep their codes. Examples are SET01–03 for settings,
ATTR01–03 for directive placement, selection or arguments, LINK07 for a missing provider or namespace, LINK08–09 for target
forms, LINK10 for a name omitted with a reason, EXTERNAL01–02 for missing or
inconsistent facts. Report the first refusal in part 1 order with code,
remedy and source site. Use `siteOf` and `output.refuseAt`, optionally
`output.relate` once in that file. Only option errors use `output.refuse`
without a site. Show the actual target file and one-based UTF-16 columns.

| Code | Condition and remedy |
| --- | --- |
| CSHARP_VERSION | SDK, target framework, reference pack or host outside the validated combination. Print required and found versions and architecture. Select .NET 11 and a supported host. |
| CSHARP_PROJECT | Missing project requirement, unresolved provider reference or missing restore assets. Show the setting or command from section 3 or 4 for that input. |
| CSHARP_METADATA | Malformed or unreadable metadata structure, unresolved type forward or incompatible assembly graph. Name the assembly and the offending reference or row. Restore or rebuild the provider. |
| CSHARP_LINK | Missing native file, ambiguous supplier, incompatible closed boundary type or callback. Name the required signature, supplier and disagreement. Correct the native declaration or supply a bridge. |
| CSHARP_EXPORT | Selected entry has no public C# form, requires an unrepresentable lifetime or collides with another public name. Name the selection, parameter or result, first offending path and its type. Name both arms when they use one CLR type. Export a function with a representable signature. |
| CSHARP_ATTRIBUTE | The CLR has no distinct or eligible metadata target or a cname signature lacks a C representation. Name the marker and declaration. |
| CSHARP_INTERNAL | API invariant failure. Preserve the origin and call Output.fail in the command. |
| CSHARP_LAYOUT | Reserved until proven necessary. A closed value, extent or static block cannot fit the actual CLR or address-space limit even after allowed indirection. Print the computed size, limit and type. |

An unsupported request in an otherwise readable namespace gives a reason
through the reader. Compiler defects
use `output.fail`. The shared exit codes are 0 for success, 1 for findings,
2 for wrong use and 3 for system failure or compiler defect. Installation
errors are launcher errors before Tsonic checks source.

## Provider assets

Follow [HLD §9](../HLD.md#9-dependencies) on both Linux x64 and Apple
silicon. Inventory the exact provider projects and their assets before
publication. A missing platform operation has no implicit binary fallback.

### Installed source and driver inputs

Keep `system` unset for portable output. Pass the registered exports
through the shared project as [driver inputs](../../../shared/design/hld/writers.md).
Register the [installed slots](../../../shared/design/hld/writers.md#installed-driver-inputs)
from the C# wrapper, including `frame` from `common:tasks/frame` and
`report` from `common:executor/loop` for failed background admission.
In the same installation request `Pointer` from
`common:pointers` as a private source type. When a native signature
mentions a pointer, refer to that exact instance, module and export after
opening the native module. This import adds neither a driver slot nor
an application mapping.
Use `program.driverRoots` for the checked identities. Select once
with part 1. Only a `launch` input admits the private driver module.
An unused registration introduces neither output nor a public export.

`Question.libraries` is the discovery-ordered list of installed packages
supplying a module. Keep each `Library` pair of folder and instance.
Use the folder to inspect the correct project and the instance to
identify its source exports. Forward the selected explicit `Use.source`,
or null when none, along with the uses, names and members. Keep two
installations of one name distinct even if their relative paths agree.
Use `referSource` for a binding into the selected project. Test empty
and transitive lists, repeated paths under distinct identities, a
renamed driver, a cycle, a synchronous fresh job without launch and
an executor-dependent application. Check the first failing use.

## Name style

Read the resolved styleNames choice from the command plan once. An API
emission defaults to styled names. Preserve unstyled source spelling
when requested. Include CS8981 only for that mode, in the property
group conditioned on the owning project in Tsonic.targets.
