# 1. From a checked program to a C# project

## 1. Inputs and selection

`emitCSharp(program, options)` consumes the immutable checked program, selected
entry ids, resolved links, framework and package identities and source paths.
It returns one project or one [refusal](07-command.md). No file access here.
Project files are relative names and text, plus requests for the command to
supply required runtime files. Identical input gives identical output.

1. Select `program.main` for an application or the requested
   `program.rows.entries` for a library. Validate externally visible types
   against [part 6](06-libraries.md). A source library has no emission.
2. Construct `BodyList` and shared `Reach` from the selected roots.
   Use `instances`, `constants`, `bodies` and `homes`, the cross-module
   flags and reached externals. Include closures and code needed by
   releases, which contribute to these same reach results. Use
   `Verified.nextReached` for inspection and `reached` in written order
   during emission. Use `completes` for fallthrough. Emit a reached
   operation even if it cannot complete. Omit dead successors. `Program.kernels` supplies device reach separately.
3. The command supplies up-to-date native assembly links for the reached
   ids as in [part 7](07-command.md). Share this selection with emission.
   Match `Supply` against the used external declaration ids. One link covers
   every application of a declaration. Validate its actual types, callback
   and receiver for each application. Check missing and duplicate links
   before building the first method. Use `Reach.origins` for a bad use.
4. Assign layouts, names and files in stable source order with row ids as
   tie breakers. Reserve recursive signatures and identities before writing
   bodies. Select only runtime facilities implied by these forms and calls.
5. Emit a typed tree of C# declarations, methods and statements for each
   unit. Validate references, visibility, labels, exits and unsafe contexts,
   then print. Add the SDK project, input checks and manifest. No C# reader,
   optimizer on printed strings or second traversal of source syntax.

Use a pure selection operation to compute the reach requested in step 2
before the command supplies links. Pass that result into project assembly.
Do not walk the bodies twice or make the command compute reach.

The public compiler interface stays that of the shared compiler. Like the
other backends, this target may import the internal program queries of
[shared part 24](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md).
A missing verified fact is a compiler defect. Questions about representation,
CLR limits and exact SDK member binding belong here.

## 2. Files

Each name in this table is a `.ts` module under `src/`.

| Folder | Modules |
| --- | --- |
| Root | `index` exposes `emitCSharp`, `options` holds typed inputs and links, `result` defines a project or a refusal. |
| `selection/` | `entries` selects roots, `exports` checks the public surface, `links` matches supply, `native` checks each closed link, `names` allocates identifiers, `units` partitions output, `runtime` selects runtime files, `refusal` owns C# diagnostic sentences. |
| `tree/` | `unit` for namespaces and declarations, `type` for type references and modifiers, `member` for signatures and fields, `expression` for typed expressions, `statement` for statements and regions, `site` for source intervals, `validate` for complete references and legal nesting. |
| `printer/` | `unit`, `member`, `type`, `expression` and `statement` print their matching rows. `literal` escapes constants, `line` emits source directives, `writer` indents and joins lines. |
| `project/` | `build` orders selection through assembly, `files` collects paths, `sdk` writes project settings and explicit items, `references` fixes input paths and aliases, `checks` generates SDK input checks, `manifest` builds ordered data, `xml` escapes MSBuild and XML values. |

The tree is a small C# vocabulary. No Core node or token string asking the
printer to choose a language action survives in it. Types distinguish named,
constructed, array, pointer and byref forms. Arguments carry value, `in`,
`ref` or `out`. Calls identify their already selected target. Blocks contain
local declarations, assignments, labels, branches, switches, checked or
unsafe scopes, returns, throws, catches with filters, finalizers, awaits and
iterator statements. Each expression knows its type and precedence.
Reject unresolved names and jumps into a protected region during validation.
Print explicit parentheses at equal precedence where reassociation changes
evaluation. Qualify framework names with `global::` and use assembly aliases
for competing native names. Escape controls, quotes and nonprinting units
independently for C#, XML and JSON. Fix UTF-8, LF and invariant numbers.

## 3. Names and source locations

Use a stable module ordinal, readable source stem and unique id within the
unit. A type, constant, function, closure, local, label and device instance
each have a distinct prefix. Use the closed row id for overloaded methods,
constructors and generic bodies. A `static readonly` value belongs to its
closed owner. Use declaration ids for references, including re-exports.
A private name never depends on a public spelling being globally unique.

Partition by module with a separate internal static class for each unit.
For unusually large modules partition between whole declarations, using
the same deterministic size policy. Keep a single body intact. The split
addresses the compilation cost measured in [section 14](../measurements.md).
Use qualified calls across classes. No run-order dependency on C# static
constructors. Build immutable constants from their known values and
establish runtime-owned storage before calling user code.

Attach `#line` to written effects using `program.site` and `program.position`.
Map to the actual source in force, with a path relative to the generated
unit. Use one-based line and column for display. Hide scaffolding with
`#line hidden` and reset at the end of the method. For generated source
use the reported expansion site. Keep site ids and file/line for runtime
faults that require them. Do not promise source lines in native stack
traces. Capture the language message independently of debug symbols.

## 4. Output

Under the selected output folder, normally `out/csharp/`, the design writes

    .tsonic
    manifest.json
    Tsonic.Program.csproj       or Tsonic.Library.csproj
    CheckedInputs.targets
    generated/
        Start.cs                 application only
        Exports.cs               library only
        M<ordinal>.cs            one or more method units
        Types<ordinal>.cs        closed layouts and dispatch tables
        Data<ordinal>.cs         constants and source locations
        Launch<ordinal>.cs       only for device launches
    runtime/                     selected C# runtime sources in their subfolders
    kernels/                     only with a device provider, see part 9

The shared command owns `.tsonic` and replacement. The manifest names
`target`, `program` with version, `framework` with SDK and reference pack,
`assembly` with the CLR identity, `start` (null for a library), generated
`files`, `exports` with module, source
name, CLR type, method, waiting and failure flags, `packages` with checked
identities and content digests, and device artifacts by launch. Use stable
relative paths. Do not include timestamps, scratch roots or installation
prefixes. The SDK supplies `bin`, `obj` and the requested publish folder.

The generated SDK project sets `TargetFramework` to `net11.0`, enables nullable
and local unsafe scopes, selects the validated .NET 11 runtime async mode,
disables default compile items, and lists the generated and runtime sources
explicitly. Preserve warnings and AOT analysis. For the executable set
`OutputType` to `Exe`, `PublishAot` to true, `AssemblyName` to `Tsonic.Program`
and the native host runtime identifier (`linux-x64` or `osx-arm64`).
Use `Release` for the published application. No copied Tsonic sources,
recompilation of a native file in the generated project or project glob into
the parent. The root project remains a separate library.

For exported entries set `OutputType` to `Library`. Derive a unique managed
assembly and namespace from the package identity with an injective identifier
encoding. For an unnamed package use the canonical ordered module and public
entry identities plus their content digest. Use `Tsonic.Exports.` followed by
that key. Expose one class per selected module. Preserve method spellings when
representable, escaping keywords. Reject a public collision with CSHARP_EXPORT. Set the assembly name explicitly after inherited
properties and verify it before compile. Record the actual name in the
manifest. Two different applications need no shared runtime singleton. For entries
that need thread dispatch, include the public host type from part 5 in the
same namespace and give its full name in the manifest.

## 5. SDK inputs and the second build

Use project references for the root library and explicit resolved references
for required assets. Keep the same framework, configuration and runtime
selection as the reader. A library with a native assembly needs its runtime
dependencies, including native assets. Preserve their relative paths.
Use `extern alias` for equal type names in distinct assemblies. Refuse an
actual assembly identity collision. A root project and generated project
must have distinct names even under inherited `Directory.Build.props`.

`CheckedInputs.targets` uses SDK build tasks to compare the expected graph
to resolved inputs after resolution, before C# compilation and again before
native compilation or publication. Verify presence, identity, content and
the selected compile/runtime role. Check resolved copies and original
implementation bytes, even for an incremental build with an unchanged
public interface. Allow SDK-generated intermediates only from these inputs.
An automatic rebuild of the root library must reproduce the checked bytes.
An unexpected version, path substitution, changed method body, additional
conflicting reference or mismatched framework stops the SDK step with the
name of the changed input and the earlier step to repeat. A reference pack
is compared with itself, never with a runtime implementation. Do not load
a compiler plugin from the Tsonic installation.

The terminal [commands](07-command.md) use this same project. A change of
inputs after checking is a build error. If unchanged, valid inputs cannot
compile because of generated code, the backend or its description is wrong.
