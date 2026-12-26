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

The import order is tree, runtime, printer, layout, selection, emit, project.
Only the last four consume checked program facts. The command uses index.ts.
createOptions, selectEntry, selectExports and selectLinks prepare emission.
Layout and OutputNames describe closed representations and bindings.
emitProject orders emitModule and startModule. emitTypes precedes instanceBody
and writeStatements within each module. printModule renders a Tree.
Directories appear with their first files. The architecture test checks
this list against the checkout in both directions.

    src/
      emit/
        adapters/
          apply.ts (not written yet)
          callback.ts (not written yet)
          foreign.ts (not written yet)
          kernel.ts (not written yet)
          plain.ts (not written yet)
        body.ts (not written yet)
        control/
          control.ts (not written yet)
          finalizer.ts (not written yet)
          jump.ts (not written yet)
          part.ts (not written yet)
          scope.ts (not written yet)
          suspend.ts (not written yet)
        frame/
          expression.ts (not written yet)
          frame.ts (not written yet)
          link.ts (not written yet)
          source.ts (not written yet)
        module.ts (not written yet)
        operations/
          build.ts (not written yet)
          call.ts (not written yet)
          closure.ts (not written yet)
          compute.ts (not written yet)
          list.ts (not written yet)
          map.ts (not written yet)
          parts.ts (not written yet)
          transfer.ts (not written yet)
        releases/
          ending.ts (not written yet)
          flags.ts (not written yet)
          handler.ts (not written yet)
          release.ts (not written yet)
          step.ts (not written yet)
          stepped.ts (not written yet)
        routine.ts (not written yet)
        slots/
          append.ts (not written yet)
          incoming.ts (not written yet)
          level.ts (not written yet)
          literal.ts (not written yet)
          mention.ts (not written yet)
          moved.ts (not written yet)
          operand.ts (not written yet)
          plan.ts (not written yet)
          space.ts (not written yet)
          store.ts (not written yet)
          variable.ts (not written yet)
        types/
          arrow.ts (not written yet)
          environment.ts (not written yet)
          interface.ts (not written yet)
          struct.ts (not written yet)
          typing.ts (not written yet)
          variant.ts (not written yet)
        values/
          arm.ts (not written yet)
          array.ts (not written yet)
          constant.ts (not written yet)
          number.ts (not written yet)
          pattern.ts (not written yet)
          place.ts (not written yet)
          shared.ts (not written yet)
          text.ts (not written yet)
          union.ts (not written yet)
          unknown.ts (not written yet)
          view.ts (not written yet)
      index.ts (not written yet)
      layout/
        box.ts (not written yet)
        class.ts (not written yet)
        constant.ts (not written yet)
        device.ts (not written yet)
        environment.ts (not written yet)
        layout.ts (not written yet)
        loan.ts (not written yet)
        raising.ts (not written yet)
        release.ts (not written yet)
        shape.ts (not written yet)
        size.ts (not written yet)
        step.ts (not written yet)
        struct.ts (not written yet)
        thread.ts (not written yet)
        union.ts (not written yet)
        view.ts (not written yet)
      printer/
        code.ts (not written yet)
        line.ts (not written yet)
        module.ts (not written yet)
        names.ts (not written yet)
        numbers.ts (not written yet)
        statement.ts (not written yet)
        strength.ts (not written yet)
        struct.ts (not written yet)
        types.ts (not written yet)
        words.ts (not written yet)
        writer.ts (not written yet)
      project/
        checks.ts (not written yet)
        emission.ts (not written yet)
        files.ts (not written yet)
        manifest.ts (not written yet)
        references.ts (not written yet)
        sdk.ts (not written yet)
        start.ts (not written yet)
        xml.ts (not written yet)
      runtime/
        Fault.cs (not written yet)
        async/
          AsyncSequence.cs (not written yet)
          Background.cs (not written yet)
          Closed.cs (not written yet)
          Events.cs (not written yet)
          Host.cs (not written yet)
          Loop.cs (not written yet)
          Native.cs (not written yet)
          Outcome.cs (not written yet)
          Sequence.cs (not written yet)
          Task.cs (not written yet)
          Wait.cs (not written yet)
        catalog.ts (not written yet)
        collections/
          Entries.cs (not written yet)
          List.cs (not written yet)
          Map.cs (not written yet)
          Set.cs (not written yet)
          Slice.cs (not written yet)
        files.ts (not written yet)
        numbers/
          Number.cs (not written yet)
          NumberText.cs (not written yet)
          SmallFloat.cs (not written yet)
        sharing/
          Atomic.cs (not written yet)
          Block.cs (not written yet)
          Count.cs (not written yet)
          Entry.cs (not written yet)
          Mutex.cs (not written yet)
          Shared.cs (not written yet)
          Uncaught.cs (not written yet)
        storage/
          Block.cs (not written yet)
          Cell.cs (not written yet)
          Object.cs (not written yet)
          Pending.cs (not written yet)
          Root.cs (not written yet)
          TextBlock.cs (not written yet)
        text/
          Case.cs (not written yet)
          Encoding.cs (not written yet)
          Format.cs (not written yet)
          Parse.cs (not written yet)
          Pattern.cs (not written yet)
          PatternCreate.cs (not written yet)
          PatternMatches.cs (not written yet)
          PatternSearch.cs (not written yet)
          PatternSteps.cs (not written yet)
          Position.cs (not written yet)
          Search.cs (not written yet)
          Text.cs (not written yet)
          Unicode.cs (not written yet)
      selection/
        arguments.ts (not written yet)
        closures.ts (not written yet)
        constructors.ts (not written yet)
        diagnostic.ts (not written yet)
        exports.ts (not written yet)
        kernels.ts (not written yet)
        links.ts (not written yet)
        modules.ts (not written yet)
        names.ts (not written yet)
        native.ts (not written yet)
        options.ts (not written yet)
        structs.ts (not written yet)
        taken.ts (not written yet)
      tree/
        binding.ts (not written yet)
        block.ts (not written yet)
        expression.ts (not written yet)
        intrinsic.ts (not written yet)
        item.ts (not written yet)
        literal.ts (not written yet)
        operator.ts (not written yet)
        precedence.ts (not written yet)
        routine.ts (not written yet)
        rows.ts (not written yet)
        run.ts (not written yet)
        statement.ts (not written yet)
        tree.ts (not written yet)
        type.ts (not written yet)
    command/
      Tsonic.Native.targets (not written yet)
      build.ts (not written yet)
      create.ts (not written yet)
      describe.ts (not written yet)
      links.ts (not written yet)
      main.ts (not written yet)
      native.ts (not written yet)
      settings.ts (not written yet)
      target.ts (not written yet)
    compiler/
      target.d.ts (not written yet)
    libraries/
      bytes.mjs
      bytes.rules.json
      bytes.ts
      callbacks.ts (not written yet)
      describe.ts (not written yet)
      document.ts (not written yet)
      find.ts (not written yet)
      forms.ts (not written yet)
      guarantees.ts (not written yet)
      homes.ts (not written yet)
      identity.ts (not written yet)
      interfaces.ts (not written yet)
      iteration.ts (not written yet)
      links.ts (not written yet)
      metadata/
        attributes.ts (not written yet)
        bytes.ts (not written yet)
        forwards.ts (not written yet)
        image.ts (not written yet)
        members.ts (not written yet)
        signatures.ts (not written yet)
        streams.ts (not written yet)
        tables.ts (not written yet)
      native.ts (not written yet)
      overloads.ts (not written yet)
      packages/
        assemblies.ts (not written yet)
        assets.ts (not written yet)
        digest.ts (not written yet)
        installed.ts (not written yet)
        record.ts (not written yet)
        sdk.ts (not written yet)
      reasons.ts (not written yet)
      signatures.ts (not written yet)
    platform/
      backend/
        bytes.ts (not written yet)
        format.cs (not written yet)
        format.rules.json (not written yet)
        format.ts (not written yet)
      choice.ts (not written yet)
      core.ts (not written yet)
      ieee.cs (not written yet)
      ieee.rules.json (not written yet)
      ieee.ts (not written yet)
      input.ts (not written yet)
      list.ts (not written yet)
      names.ts (not written yet)
      strings.cs (not written yet)
      strings.rules.json (not written yet)
      strings.ts (not written yet)
      unicode.ts (not written yet)
      utf8.ts (not written yet)
      wide.cs (not written yet)
      wide.rules.json (not written yet)
      wide.ts (not written yet)
      words.ts (not written yet)
    scripts/
      binaries.mjs (not written yet)
      build.mjs
      command-package.mjs (not written yet)
      native-command.mjs (not written yet)
      pattern-reader.mjs (not written yet)
      target-sources.mjs (not written yet)
      target.mjs (not written yet)
      unicode.mjs (not written yet)
    test/
      architecture/
        rules.ts
        structure.test.mjs
      cases/
        cases.test.mjs (not written yet)
      command/
        command.test.mjs (not written yet)
        contract.test.mjs (not written yet)
      cost/
        cost.test.mjs (not written yet)
      kernels/
        kernels.test.mjs (not written yet)
      libraries/
        libraries.test.mjs (not written yet)
      output/
        output.test.mjs (not written yet)
      programs/
        memory.test.mjs (not written yet)
        programs.test.mjs (not written yet)
      runtime/
        runtime.test.mjs (not written yet)
      selection/
        selection.test.mjs (not written yet)
      self/
        self.test.mjs (not written yet)
      support/
        adapter.mjs (not written yet)
        boundary/
          boundary.csharp.ts (not written yet)
          callbacks.cs (not written yet)
          operations.cs (not written yet)
          unknown.cs (not written yet)
        build.mjs (not written yet)
        client.mjs (not written yet)
        command.mjs (not written yet)
        emission.mjs (not written yet)
        handbook.mjs (not written yet)
        heap.cs (not written yet)
        join.mjs (not written yet)
        native.mjs (not written yet)
        patterns.mjs (not written yet)
        program.mjs (not written yet)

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
