# 1. From a checked program to C# source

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
3. The command supplies native declaration and metadata links for the reached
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
   then print. Collect the source paths for the manifest. No C# reader,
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
        body.ts
        control/
          control.ts (not written yet)
          finalizer.ts
          jump.ts
          part.ts (not written yet)
          scope.ts
          suspend.ts (not written yet)
        frame/
          expression.ts (not written yet)
          frame.ts
          link.ts (not written yet)
          source.ts (not written yet)
        module.ts
        operations/
          build.ts
          call.ts
          closure.ts (not written yet)
          compute.ts
          list.ts (not written yet)
          map.ts (not written yet)
          parts.ts
          transfer.ts
        releases/
          ending.ts
          flags.ts
          handler.ts
          release.ts
          step.ts
          stepped.ts (not written yet)
        routine.ts (not written yet)
        slots/
          append.ts (not written yet)
          incoming.ts (not written yet)
          level.ts (not written yet)
          literal.ts (not written yet)
          mention.ts (not written yet)
          moved.ts (not written yet)
          operand.ts
          plan.ts
          space.ts (not written yet)
          store.ts (not written yet)
          variable.ts
        types/
          arrow.ts (not written yet)
          environment.ts (not written yet)
          interface.ts (not written yet)
          struct.ts
          typing.ts (not written yet)
          variant.ts
        values/
          arm.ts (not written yet)
          array.ts (not written yet)
          constant.ts
          number.ts
          pattern.ts (not written yet)
          place.ts
          shared.ts
          text.ts (not written yet)
          union.ts
          unknown.ts (not written yet)
          view.ts (not written yet)
      index.ts
      layout/
        box.ts (not written yet)
        class.ts
        constant.ts (not written yet)
        device.ts (not written yet)
        environment.ts (not written yet)
        layout.ts
        loan.ts (not written yet)
        raising.ts (not written yet)
        release.ts (not written yet)
        shape.ts
        size.ts (not written yet)
        step.ts (not written yet)
        struct.ts (not written yet)
        thread.ts (not written yet)
        union.ts
        view.ts (not written yet)
      printer/
        code.ts
        line.ts (not written yet)
        module.ts
        names.ts (not written yet)
        numbers.ts
        statement.ts
        strength.ts (not written yet)
        struct.ts
        types.ts
        words.ts
        writer.ts (not written yet)
      project/
        emission.ts
        files.ts
        messages.ts
        start.ts
      runtime/
        Fault.cs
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
        catalog.ts
        collections/
          Entries.cs (not written yet)
          List.cs (not written yet)
          Map.cs (not written yet)
          Set.cs (not written yet)
          Slice.cs (not written yet)
        files.ts
        numbers/
          Number.cs
          NumberText.cs (not written yet)
          SmallFloat.cs
        sharing/
          Atomic.cs (not written yet)
          Block.cs (not written yet)
          Count.cs (not written yet)
          Entry.cs (not written yet)
          Mutex.cs (not written yet)
          Shared.cs (not written yet)
          Uncaught.cs (not written yet)
        storage/
          Allocation.cs
          Cell.cs
          Object.cs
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
        exports.ts
        kernels.ts (not written yet)
        links.ts (not written yet)
        modules.ts (not written yet)
        names.ts (not written yet)
        native.ts (not written yet)
        options.ts
        structs.ts (not written yet)
        taken.ts (not written yet)
      tree/
        binding.ts (not written yet)
        block.ts (not written yet)
        expression.ts
        intrinsic.ts (not written yet)
        item.ts
        literal.ts (not written yet)
        operator.ts
        precedence.ts (not written yet)
        routine.ts
        rows.ts (not written yet)
        run.ts (not written yet)
        statement.ts
        tree.ts
        type.ts
    command/
      manifest.ts
      build.ts
      describe.ts
      links.ts (not written yet)
      main.ts
      settings.ts
      setup.ts
      target.ts
    compiler/
      target.d.ts (not written yet)
    libraries/
      tool.ts
      tool.rules.json
      tool.mjs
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
      target.mjs (not written yet)
      unicode.mjs (not written yet)
    test/
      architecture/
        rules.ts
        structure.test.mjs
      cases/
        cases.test.mjs (not written yet)
      command/
        command.test.mjs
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
        programs.test.mjs
      runtime/
        runtime.test.mjs
      selection/
        selection.test.mjs (not written yet)
      self/
        self.test.mjs (not written yet)
      support/
        project.mjs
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
    generated/
        Start.cs                 application only
        Exports.cs               library only
        Messages.cs              shared numeric fault texts when needed
        M<ordinal>.cs            one or more method units
        Types<ordinal>.cs        closed layouts and dispatch tables
        Data<ordinal>.cs         constants and source locations
        Launch<ordinal>.cs       only for device launches
    runtime/                     selected C# runtime sources in their subfolders


The shared command owns `.tsonic` and replacement. The manifest names
`target`, `program` with version, `profile` (net11.0), `framework` with SDK and reference pack,
`start` (null for a library), generated
`files`, `exports` with module, source
name, CLR type, method, waiting and failure flags, `packages` with checked
identities and content digests, and device artifacts by launch. Use stable
relative paths. Do not include timestamps, scratch roots or installation
prefixes. The SDK supplies `bin`, `obj` and the requested publish folder.

This is the whole output. A project in memory represents these files.
The user's [SDK project](07-command.md) includes generated and runtime
sources alongside any local native files. Use one static Main independent
of the project name. Use explicit namespace qualification and enable
nullable annotations within sources that need them.

For exported entries the user selects a class library. Derive a namespace from the package identity with an injective identifier
encoding. For an unnamed package use the canonical ordered module and public
entry identities plus their content digest. Use `Tsonic.Exports.` followed by
that key. Expose one class per selected module. Preserve method spellings when
representable, escaping keywords. Reject a public collision with CSHARP_EXPORT. Two different applications need no shared runtime singleton. For entries
that need thread dispatch, include the public host type from part 5 in the
same namespace and give its full name in the manifest.

## 5. User build

The user references native npm library projects from their project.
Read restored assets for external library metadata. The user is responsible
for rebuilding from the same inputs. Regenerate after changes to sources,
references, framework or restore graph. No SDK hook runs at publish.
The compiler cannot detect edits after generation. If unchanged valid
inputs fail to compile because of generated code, the backend or its description is wrong.
