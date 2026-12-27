# 1. Output

## 1. Inputs and selection

`emitCSharp(program, options)` consumes the immutable checked program, selected
entry ids, resolved links, framework and package identities and source paths.
It returns one project or one [refusal](07-command.md). No file access here.
Project files are relative names and text, plus requests for the command to
supply required runtime files. Identical input gives identical output.

Each generated C# source enables nullable annotations and disables nullable
flow warnings locally. Keep annotations on exported signatures so C#
callers see optional references. Tsonic verifies absence before emission.
Reanalyzing generated decision graphs in the SDK 11.0.100 nullable walker
can crash the compiler. Keep caller, provider and runtime files under their
own nullable settings. Never change project-wide warnings for this.

1. Select `program.main` for an application or the requested
   `program.rows.entries` for a library. Validate externally visible types
   against [part 6](06-libraries.md). A source library has no emission.
2. Construct `BodyList` and shared `Reach` from the selected roots.
   Use `instances`, `constants`, `bodies` and `homes`, the cross-module
   flags and reached externals. Include closures and code needed by
   releases, which contribute to these same reach results. Use
   `Verified.nextReached` for inspection and `reached` in written order
   during emission. Use `completes` for fallthrough. Emit a reached
   operation even if it cannot complete. Omit dead successors.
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
        body.ts
        control/
          finalizer.ts
          jump.ts
          iteration.ts
          ready.ts
          scope.ts
          suspend.ts
        frame/
          frame.ts
        module.ts
        operations/
          build.ts
          call.ts
          closure.ts
          compute.ts
          list.ts
          map.ts
          parts.ts
          transfer.ts
        releases/
          ending.ts
          flags.ts
          handler.ts
          release.ts
          step.ts
          stepped.ts
        slots/
          accessor.ts
          append.ts
          lending.ts
          places.ts
          operand.ts
          plan.ts
          variable.ts
        types/
          dispatch.ts
          environment.ts
          interface.ts
          struct.ts
          variant.ts
        values/
          array.ts
          constant.ts
          number.ts
          pattern.ts
          place.ts
          shared.ts
          text.ts
          union.ts
          unknown.ts
          view.ts
      index.ts
      layout/
        class.ts
        layout.ts
        loan.ts
        platform.ts
        shape.ts
        size.ts
        stride.ts
        union.ts
        view.ts
      printer/
        callback.ts
        projection.ts
        publication.ts
        async.ts
        attribute.ts
        code.ts
        collections.ts
        module.ts
        native.ts
        numbers.ts
        statement.ts
        struct.ts
        types.ts
        words.ts
        work.ts
      project/
        emission.ts
        files.ts
        messages.ts
        start.ts
      runtime/
        Fault.cs
        inspection/
          Fields.cs
        async/
          AsyncSequence.cs
          Background.cs
          Closed.cs
          Events.cs
          Host.cs
          Imports.cs
          Loop.cs
          Native.cs
          Publication.cs
          Outcome.cs
          Sequence.cs
          Task.cs
          Wait.cs
        catalog.ts
        collections/
          Arrays.cs
          ManagedArrays.cs
          Entries.cs
          TextArrays.cs
          Items.cs
          Fixed.cs
          List.cs
          Map.cs
          TextKey.cs
          Slice.cs
        files.ts
        numbers/
          Number.cs
          NumberText.cs
          SmallFloat.cs
        patterns/
          Pattern.cs
          PatternCreate.cs
          PatternData.cs
          PatternSets.cs
          PatternIterator.cs
          PatternRewrite.cs
          PatternMatches.cs
          PatternSearch.cs
          PatternSteps.cs
        sharing/
          Atomic.cs
          Block.cs
          Count.cs
          Entry.cs
          Mutex.cs
          Shared.cs
          Uncaught.cs
        storage/
          Allocation.cs
          Binding.cs
          Foreign.cs
          Managed.cs
          Place.cs
          Cell.cs
          Handles.cs
          ReferenceHandles.cs
          Object.cs
          Pending.cs
          Root.cs
          TextBlock.cs
        text/
          Boundary.cs
          Case.cs
          Encoding.cs
          Format.cs
          Message.cs
          Parse.cs
          Parts.cs
          Position.cs
          Search.cs
          Text.cs
          TextItems.cs
          Unicode.cs
      selection/
        diagnostic.ts
        delegate.ts
        publication.ts
        attributes.ts
        properties.ts
        arguments.ts
        assembly.ts
        generic.ts
        public-names.ts
        public-ownership.ts
        exports.ts
        links.ts
        modules.ts
        names.ts
        native.ts
        options.ts
      tree/
        publication.ts
        attribute.ts
        binding.ts
        expression.ts
        item.ts
        operator.ts
        routine.ts
        statement.ts
        tree.ts
        type.ts
    command/
      fields.ts
      providers.ts
      native.ts
      manifest.ts
      build.ts
      describe.ts
      links.ts
      main.ts
      settings.ts
      setup.ts
      target.ts
    libraries/
      tool.cs
      tool.ts
      tool.rules.json
      tool.mjs
      bytes.mjs
      bytes.rules.json
      bytes.ts
      callbacks.ts
      describe.ts
      find.ts
      forms.ts
      guarantees.ts
      homes.ts
      interfaces.ts
      iteration.ts
      links.ts
      markers.ts
      native.ts
      overloads.ts
      packages/
        document.ts
        identity.ts
        attributes.ts
        bytes.ts
        forwards.ts
        image.ts
        members.ts
        signatures.ts
        streams.ts
        tables.ts
        assemblies.ts
        assets.mjs
        assets.rules.json
        assets.cs
        assets.ts
        digest.ts
        record.ts
        sdk.ts
      reasons.ts
      signatures.ts
    platform/
      backend/
        bytes.ts
        format.ts
      choice.ts
      core.ts
      ieee.cs
      ieee.rules.json
      ieee.ts
      input.ts
      list.ts
      names.ts
      strings.ts
      unicode.ts
      utf8.ts
      wide.cs
      wide.rules.json
      wide.ts
      words.ts
    providers/
      memory/
        memory.csproj
        src/
          index.cs
      pointers/
        pointers.csproj
        src/
          index.cs
      simd/
        simd.csproj
        src/
          vector.cs
          whole.cs
    scripts/
      binaries.mjs
      build.mjs
      command-package.mjs
      native-command.mjs
      notices.mjs
      pattern-data.mjs
      pattern-reader.mjs
      target.mjs
      unicode.mjs
    test/
      architecture/
        rules.ts
        structure.test.mjs
      cases/
        cases.test.mjs
        generated.test.mjs
        exits.mjs
      command/
        command.test.mjs
        installation.test.mjs
        projection.test.mjs
        providers.test.mjs
        native.test.mjs
      cost/
        Measure.cs
        cases.mjs
        cost.test.mjs
        basics/
          main.ts
          Hand.cs
        growth/
          main.ts
          Hand.cs
        lists/
          main.ts
          Hand.cs
        operations/
          main.ts
          Hand.cs
        waits/
          main.ts
          Hand.cs
      libraries/
        libraries.test.mjs
      programs/
        union-storage.test.mjs
        memory.test.mjs
        programs.test.mjs
        owners.test.mjs
        places.test.mjs
      runtime/
        dispatcher.test.mjs
        probe.mjs
        runtime.test.mjs
      support/
        project.mjs
        adapter.mjs
        Caller.cs
        direct.mjs
        CaseProvider.cs
        build.mjs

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

Keep installed aggregate layouts by TypeId for this emission. A recursive
edge cannot expose an incomplete layout. Borrow field rows from the program
during selection. The printer shares local spellings, default declarations
and module constant references within one output, indexed by slot or
constant id. No name table survives into the next project.

Use a stable module ordinal, readable source stem and unique id within the
unit. A type, constant, function, closure, local and label
each have a distinct prefix. Use the closed row id for overloaded methods,
constructors and generic bodies. A `static readonly` value belongs to its
closed owner. Use declaration ids for references, including re-exports.
A private name never depends on a public spelling being globally unique.

Keep one internal static partial class M0. Closures, dispatch tables and
release helpers share private members. Separate classes would require
wider access and cross-class qualification for the same closed rows.
Place methods by their definition module, including specializations.
For multiple parts derive source names from the package instance and
module name digest (module id for in-memory emission without a digest).
M0.cs holds shared declarations or the entire single-part program.
Split again before the next complete member group would exceed 8,192
lines including the file wrapper. Keep a larger single group intact.
Number the continuations within that module. No run-order dependency on C# static
constructors. Build immutable constants from their known values and
establish runtime-owned storage before calling user code.

Mark generated C# with the auto-generated header. In the compiler's own
Command.csproj disable EnableTrimAnalyzer, EnableAotAnalyzer and
EnableSingleFileAnalyzer. These Roslyn passes duplicate expensive analysis
of closed generated code. Preserve the IL checks at NativeAOT publication
and all ordinary compiler diagnostics. New project instructions explain
these settings. Existing projects retain their analyzer choices.

Attach `#line` to calls and potentially failing expressions using `program.site` and `program.position`.
Skip pure moves, labels and declarations. For an invalid directive path
(quote or line separator) or a line outside the CLR range, retain the
original site on Line and in an escaped source comment. Hide that span. Give the path on the first
mapping in each method and when it changes. Count physical lines between
calls. Use a number-only directive when the logical line would drift,
including two calls on one source line. Map to the actual source in force, with a path relative to the generated
unit. For in-memory projects with no source root and synthetic language operations, use hidden lines. Use one-based line and column for display. Hide scaffolding with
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
        M0.cs                    single unit or shared declarations
        M_<digest>.cs            module methods, _1, _2 etc. for continuations
        Module<source>.cs        in-memory fallback without a digest
        Types<ordinal>.cs        closed layouts and dispatch tables
        Data<ordinal>.cs         constants and source locations
    runtime/                     selected C# runtime sources in their subfolders


The shared command owns `.tsonic` and replacement. The manifest names
`target`, `program` with version, `profile` (net11.0), `framework` with evaluated `target`, `sdk` and `referencePack`,
`host` (qualified host type or null),
`start` (null for a library), generated
`files`, `exports` with module, source
name, CLR type, method, waiting and failure flags, `packages` with checked
identities and content digests. Use stable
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
that key. Encode package identities as Package followed by each Unicode scalar
as an underscore and decimal digits. For an unnamed library use Content
followed by the encoded digest of the ordered module and entry names and
rendered implementation files. A module class takes the leaf name without .ts.
If two leaves collide or a method would bear the name of its class, use
Module followed by the encoded module path. Preserve method spellings when
representable, escaping keywords. Reject a public collision with CSHARP_EXPORT. Two different applications need no shared runtime singleton. For entries
that need thread dispatch, include the public host type from part 5 in the
same namespace and give its full name in the manifest.

## 5. Public CLR signatures for 0.3.0

P means the public form of a component. These rules govern the C# caller only. Reject the first incompatible child at its declaration with CSHARP_EXPORT. Part 06 covers the reverse direction at native calls.

| Tsonic | CLR form and direction | Lifetime and cost |
| --- | --- | --- |
| Numbers, boolean, Index, unknown | CLR scalar or object, both ways | Copy bits or retain the object. Check the index bound. Constant time. |
| Text, optional values | string, nullable P | Copy text by length. Use null only for absence. |
| Class requiring @finish, directly or through owned fields | Refused | Export a wrapper that finishes the resource before returning. |
| Arrays, lists, data records and classes with public data only | P[], generated struct | Copy recursively, check extents and write back changes. Linear in contents. |
| Union | object with distinct CLR arm types | Test tag or type, copy the active arm. For colliding arms export two functions. |
| Slice input | ReadOnlySpan<P> or mutable Span<P> for synchronous layout-compatible data with no retention. Otherwise P[]. | Pin only for the call. Otherwise copy in order, keep storage through completion and write mutable elements back before release. |
| Read result | Copy scalar, text or small data value | Convert before releasing inputs. No address leaves the wrapper. Use owned values for mutable results. |
| Map, Set | IReadOnlyDictionary<K,V>, IReadOnlySet<K> for read or owned inputs. Mutable inputs use ref Dictionary<K,V>, ref HashSet<K>. Dictionary<K,V>, HashSet<K> out. | Copy entries in enumeration order, linear expected cost. CLR order is unspecified. Export an array when order matters. |
| Sequence, AsyncSequence | IEnumerable<P>, IAsyncEnumerable<P> out only | Each step copies the item. Dispose or DisposeAsync closes the cursor once. Accept arrays instead of input cursors. |
| Value class owning a drop hook or private state, no loans or mandatory finish | Sealed IDisposable handle as direct input or owned result | One typed native slot per live handle. Constant-time access. Move the payload on transfer. Explicit disposal runs its release policy. |
| Reference class | Sealed handle named for the source class, both ways | One handle per live identity. Borrow for a call or transfer the owner. IDisposable runs the same release as source scope exit. Constant time excluding cleanup. Use exported functions for operations. |
| Error | System.Exception | Copy message text in either direction. |
| Task | Task or Task<P> result | Keep imported loans through completion. Await before passing an input. A CLR ref requires proof of synchronous completion. |
| Function, interface | Immediate delegate input or consuming single-method delegate input | Root through use. End the consumed target once. Return data instead of a callable. |
| Shared, Weak, Atomic, Mutex | No copied representation | Export operations on an owning handle. A copy loses synchronization or identity. |
| Position, RegExp, Match, bare null | No standalone representation | Export offsets, pattern text or matched data. Use a nullable value for absence. |

Keep function spelling on a static module class. Escape keywords with @. Qualify
module collisions by path. Use the shared public names for classes and interfaces, qualifying
collisions by module path. Use the first exported alias of a structural type
in source order, else its kind and shared eight-character structural code.
Report extended codes, public names, kinds, parts, aliases and origins in the manifest.
For conflicting declarations append the encoded module path and shared code to
each colliding name. The code distinguishes closed applications at one location.
The function owner in the manifest gives the namespace for generated types.

### Reference ownership

Only a top-level owned reference result or direct reference input crosses
as a handle. Keep reference fields inside Tsonic. Expose operations as
module functions. A sealed handle has a private constructor. Its cell holds
the native owner at a stable address. Acquire shared or exclusive access
before the call, retaining loans until completion. Pass a consumed owner
only after all conversions succeed. Return a mutable replacement to the
caller even on a failing body. Transfer a task result only on successful
conversion. Ordinary result cleanup continues to own failed conversions.

The address indexes a weak handle reference. A transferred owner can
return to the same handle. Forget the address before freeing the object
so reuse cannot revive an old handle. Guard lookup, loan counts and
transfer with one lock. Run no Tsonic cleanup under the lock. Dispose
detaches the owner once and invokes its generated element release policy.
The caller must dispose a live owner. There is no finalizer running user
code. A consumed handle rejects access until the owner returns. Only
libraries exposing reference handles need the registry.

### Single-owner value handles

For a direct value class with a drop hook or private field anywhere in
its owned contents, keep one native slot of the
closed storage type in a sealed class named by the public type rules.
The handle contains no public fields. It shares the lease protocol with
reference handles. A read can coexist with reads. A mutable or consuming
call excludes all other access, including callback reentry and other threads.
Hold async borrows through completion. Reject conflicting access before
moving any input. A mutable update changes the slot itself.

Move an owned argument out exactly once, leaving the old handle empty
even on a failing call. An owned result initializes a fresh handle.
Do not register addresses for value handles. Reject access to an empty
handle with ObjectDisposedException naming the class. Dispose detaches
a live payload once, frees the slot and invokes the ordinary release policy
outside the lock. A forgotten handle never runs its drop hook. No finalizer
executes user code. Use `using` at the caller.

Reject classes containing loans or requiring explicit finish. Keep the
finish operation inside Tsonic. Reject nested owner handles in records,
collections and unions. Offer a separate handle or a snapshot instead.

## 6. User build
The user references native npm library projects from their project.
Read restored assets for external library metadata. The user is responsible
for rebuilding from the same inputs. Regenerate after changes to sources,
references, framework or restore graph. No SDK hook runs at publish.
The compiler cannot detect edits after generation. If unchanged valid
inputs fail to compile because of generated code, the backend or its description is wrong.
