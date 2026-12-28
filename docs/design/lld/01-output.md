# 1. Output

[Forms in C#](../lowering.md) selects the representation.

## 1. Directory structure

Check this list against the checkout in both directions. [Part 8](08-tests.md#1-files) gives each test folder its subject.

    src/
      emit/
        body.ts
        control/
          result.ts
          control.ts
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
          local-closure.ts
          local-record.ts
          accessor.ts
          placement.ts
          lending.ts
          places.ts
          retained.ts
          forms.ts
          nullable.ts
          operand.ts
          plan.ts
          prefixes.ts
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
        address.ts
        plain.ts
        class.ts
        layout.ts
        loan.ts
        platform.ts
        shape.ts
        size.ts
        union.ts
        view.ts
      printer/
        foreign.ts
        plain.ts
        pointer.ts
        callback.ts
        projection.ts
        publication.ts
        attribute.ts
        code.ts
        control.ts
        collections.ts
        module.ts
        loan.ts
        symbol.ts
        native.ts
        numbers.ts
        statement.ts
        struct.ts
        types.ts
        words.ts
        runtime/
          async.ts
          endpoint.ts
          executor.ts
          reports.ts
          operations.ts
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
          Alarm.cs
          Registration.cs
          Slots.cs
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
          Count.cs
          Entry.cs
          Mutex.cs
          Shared.cs
          Uncaught.cs
        storage/
          Endpoint.cs
          Capacity.cs
          Binding.cs
          Foreign.cs
          Managed.cs
          Place.cs
          Loan.cs
          Handles.cs
          ReferenceHandles.cs
          Pending.cs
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
          Unicode.cs
      selection/
        foreign.ts
        diagnostic.ts
        exports.ts
        delegate.ts
        publication.ts
        attributes.ts
        properties.ts
        arguments.ts
        assembly.ts
        generic.ts
        public-names.ts
        public-ownership.ts
        links.ts
        modules.ts
        names.ts
        native.ts
        options.ts
        runtime/
          endpoint.ts
          executor.ts
          reports.ts
          operations.ts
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
      images.ts
      source.ts
      raw.ts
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
        assets.ts
        bytes.ts
        tool.ts
      choice.ts
      core.ts
      bitcast.ts
      input.ts
      list.ts
      names.ts
      unicode.ts
      utf8.ts
      words.ts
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
        pending-handles.json
        raw.mjs
        rules.ts
        structure.test.mjs
        managed.mjs
        managed.test.mjs
        dependencies.test.mjs
        native.json
        pending.json
      cases/
        cases.test.mjs
        ticket.test.mjs
        generated.test.mjs
        exits.mjs
      command/
        source-import.test.mjs
        event-offer.test.mjs
        pointers.test.mjs
        runtime.test.mjs
        command.test.mjs
        metadata.test.mjs
        installation.test.mjs
        projection.test.mjs
        providers.test.mjs
        native.test.mjs
      cost/
        Measure.cs
        cases.mjs
        cost.test.mjs
        basics/
          Hand.cs
        growth/
          Hand.cs
        lists/
          Hand.cs
        operations/
          Hand.cs
        waits/
          clock.cs
          Hand.cs
      libraries/
        client.mjs
        libraries.test.mjs
      programs/
        control.test.mjs
        suppliers.test.mjs
        checked.test.mjs
        union-storage.test.mjs
        memory.test.mjs
        programs.test.mjs
        owners.test.mjs
        places.test.mjs
      runtime/
        process-slot.test.mjs
        readiness.test.mjs
        closing.test.mjs
        collections.test.mjs
        dispatcher.test.mjs
        probe.mjs
        runtime.test.mjs
        values.test.mjs
      self/
        self.test.mjs
      support/
        executor.mjs
        process-slot.mjs
        locations.mjs
        project.mjs
        adapter.mjs
        Caller.cs
        direct.mjs
        CaseProvider.cs
        build.mjs

## 2. Imports
The import order is tree, runtime, printer, layout, selection, emit, project.
Only the last four consume checked program facts. The command uses index.ts.
Layout owns validation and escaping of qualified CLR identifiers for both physical types and method references. Selection owns the mapping from checked declarations to suppliers. Options describe target choices. Layout and OutputNames give closed representations and bindings.
emitProject reserves methods before emitTypes and emitModule. startModule supplies the application entry. printModule renders a Tree.

## 3. What is read from Program

The exported `emitCSharp` borrows the checked program and consumes `owned<CSharpOptions>` from `createOptions` on both success and [refusal](07-command.md).
The command calls `emitProject` with its local options, retaining framework and package identities for the manifest. Neither emitter accesses files.
Project files are relative names and text, plus requests for the command to supply required runtime files. Identical input gives identical output.

## 4. Tree

The typed C# tree contains no checked operations. Layout supplies closed plain rows. Selection supplies the broker method numbers, failure field positions and tag values. The runtime printers consume these rows and symbols without importing layout, selection or Program. Slots and closed signatures give operand and result types. Operator kinds fix precedence. Arguments
carry value, `in`, `ref` or `out`. Resolve names and access when reserving and filling declarations. Build typed blocks and choose transfers by
part 4 §8. A return in a local consumer stays a return.
The C# compiler checks label visibility, uniqueness and protected regions when building the generated units. Test every jump form there.

## 5. Printer

Print explicit parentheses at equal precedence where reassociation changes evaluation. Qualify framework names with `global::` and use assembly aliases
for competing native names. Escape controls, quotes and nonprinting units independently for C#, XML and JSON. Fix UTF-8, LF and invariant numbers.

Each generated C# source enables nullable annotations and disables nullable flow warnings locally. Keep annotations on exported signatures so C#
callers see optional references. Tsonic verifies absence before emission.
Reanalyzing generated decision graphs in the SDK 11.0.100 nullable walker can crash the compiler. Keep caller, provider and runtime files under their
own nullable settings. Never change project-wide warnings for this.

## 6. Names

Keep installed aggregate layouts by TypeId for this emission. A recursive edge cannot expose an incomplete layout. Borrow field rows from the program
during selection. The printer shares local spellings, default declarations and module constant references within one output, indexed by slot or
constant id. No name table survives into the next project.
Shapes borrows the selected module owners directly from OutputNames. Resolve native types, including nested arguments, when constructing
the closed type. Print and check the same spelling. Never link names by substitution in C# or a serialized signature. Refuse a missing owner.

Preserve authored case and spelling in each declaration and use. Escape keywords with @.
Suffix only actual collisions, including conflicts with runtime types, CLR names and nested payloads. Use identity-based names for compiler-created details. Choose generated pattern locals after source locals. Qualify shared constants through M0.
Keep static readonly values with their closed owner. Use declaration ids even for re-exports.
A private name never depends on a public spelling being globally unique.

Keep closures, dispatch tables and release helpers private in one internal static partial class M0 to avoid wider access and cross-class qualification.
Place methods by their definition module, including specializations.
For multiple parts derive source names from the package instance and module name digest (module id for in-memory emission without a digest).
M0.cs holds shared declarations or the entire single-part program. Split again before the next complete member group would exceed 8,192
lines including the file wrapper. Keep a larger single group intact.
Number continuations per module. Initialize constants from known values and runtime storage before user code, independently of C# static constructor order.

Use the auto-generated header. Only the compiler's Command.csproj disables EnableTrimAnalyzer, EnableAotAnalyzer and EnableSingleFileAnalyzer. These Roslyn passes duplicate expensive analysis
of closed generated code. Preserve the IL checks at NativeAOT publication and all ordinary compiler diagnostics. New project instructions explain
these settings. Existing projects retain their analyzer choices.

Use the checked name for a named local. Use the supplied origins of operations and slots for #line and errors. Keep every role. ImplicitCopy alone grants no substitution.
Keep authored names on public types, fields, methods and export parameters.
In each routine allocate identifiers across nested scopes together. Count catch variables,
wait results and flags too. A source variable called failure must survive a cleanup catch.
Use @ only in C# syntax. Compare and publish CLR names without it. Encode nonidentifiers and the reserved Encoded_ prefix
as Encoded followed by decimal scalars prefixed by underscores. Use Encoded_ArgN only for an unnamed input.
When a property would have its enclosing type's name, use Encoded_Field and the same scalar suffix. Test event with a field event.
In Exports.cs keep public declarations in the export namespace. Forward arguments and refs in one expression to internal ExportCalls.Encoded_CallN
in Tsonic.Generated. Put all conversion bodies and projection helpers there.
Qualify references across these namespaces. A public Text, M0 or Projection0 then keeps its name without hiding internal types. Relocate both namespaces
together in the embedded reader and case batches. Test Text with a string field.

Attach `#line` to calls and potentially failing expressions using `program.site` and `program.position`.
Skip pure moves, labels and declarations. For an invalid directive path
(quote or line separator) or a line outside the CLR range, retain the
original site on Line and in an escaped source comment. Hide that span. Give the path on the first mapping in each method and when it changes. Count physical lines between
calls. Use a number-only directive when the logical line would drift, including two calls on one source line. Map to the actual source in force, with a path relative to the generated
unit. For in-memory projects with no source root and synthetic language operations, use hidden lines. Use one-based line and column for display. Hide scaffolding with
`#line hidden` and reset at the end of the method. For generated source
use the reported expansion site. Keep site ids and file/line for runtime faults that require them. Do not promise source lines in native stack
traces. Capture the language message independently of debug symbols.

Use `Tsonic.Exports.Package` followed by each package name scalar encoded as an underscore and decimal digits. For unnamed libraries use the fixed
`Tsonic.Exports.Unnamed` in the owning assembly. Never hash code or entry lists.
Use the file stem for the generated module class. On a module collision or a method matching its class name use Module and the encoded module path. Only for a path shared by
distinct packages add a double underscore and the encoded instance. Escape keywords. Refuse incompatible fixed names with CSHARP_EXPORT.
Include part 5’s Host in this namespace only where required.

## 7. Runtime

The runtime owns Tsonic.Runtime. Keep generated parts of runtime types there too, including Fault,
Loop, Events, UnionLoan and the check site entry. Use the same scope for Messages.
Keep user products in Tsonic.Generated. Use a qualified reference for each type hidden by an authored name.
Preserve Socket, Registration, Mutex, Text, List, Task and String in one program using their runtime counterparts.
The project requests the runtime files for its selected forms. The [build output](#9-files-of-a-build) records those files.
Combine runtime requirements through each closed type argument, including fields never read by the selected methods.
For `Shared<Mutex<State>>` select both sharing and mutex support, even if no constructor or lock call occurs.

## 8. Selection

1. Call `select(program, choices)` once under [shared part 24, Selection](../../../../tsonic/spec/current/lld/24-native-targets.md#2-selection).
   Pass no choices for an application. Keep library requests in order.
   Report the first SelectionIssue with its supplied position or whole request.
   Preserve ApplicationChoices, NoLibraryEntry, InvalidId, InvalidRoot,
   Missing, Ambiguous and Repeated, including a repeated name across id and name requests.
2. Schedule `selection.demand` in supplied order by subject, reason and
   exporting home. Keep first sites and process every use. Emit a CLR
   definition once. Respect separate construction, ownership and End demand,
   including exported results. Read bodies, contents, loans, names
   and selected attributes from this selection. Use `nextReached` for
   dependencies and `reached` in written order even without completion.
   Keep structural ids. Omit the language module only for empty packageInstance, name and displayPath together.
3. Apply [device policy](09-kernels.md) before Supply. Gather file and
   assembly providers. Bind each demanded external to its provider position
   once with Supply. A missing or repeated provider stops here.
4. Now compute aggregate shapes, public forms and ownership. Build the
   adapters from the bound positions. Part 6 checks each closed ABI.
   Reserve recursive layouts and signatures. Place definitions by module,
   including arrows in their defining home. Choose runtime files for these forms.
5. Emit a typed tree of C# declarations, methods and statements for each
   unit. Resolve references and exits and restrict unsafe contexts before
   printing. Use §4 for the CLR checks. Collect the source paths for the manifest. No C# reader,
   optimizer on printed strings or second traversal of source syntax.

For `export {f as g}` in api.ts expose `Api.g()`. Keep distinct origins through native sharing. Locate a refused projection with
`siteOf(program, entry.origin)` from part 24, Selection, even for a
re-export. Keep the parameter and field path in the message. Never substitute the instance, type, parameter or field origin for the selected value's site. Return no files on refusal.

## 9. Files of a build

Under the selected output folder, normally `out/csharp/`, the design writes

    .tsonic
    manifest.json
    generated/
        Start.cs                 application only
        Exports.cs               library only
        Messages.cs              fixed language faults when needed
        M0.cs                    single unit or shared declarations
        M_<digest>.cs            module methods, _1, _2 etc. for continuations
        Module<source>.cs        in-memory fallback without a digest
        Types<ordinal>.cs        closed layouts and dispatch tables
        Data<ordinal>.cs         constants and source locations
    runtime/                     selected C# runtime sources in their subfolders


The shared command owns `.tsonic` and replacement. The manifest contains
`target`, `program` with version, `profile` (net11.0), evaluated framework,
SDK and reference pack, qualified `host` or null, `start` (null for a library),
`files`, `exports` in request order, `types`, `packages` and reference identities
and content digests per part 7. Record each export’s root (instance and module), name, CLR owner, method, wait and failure flags. Read its signature in Exports.cs.
Use stable relative paths without timestamps, installation prefixes or SDK products.

This is the whole output. A project in memory represents these files. The user's [SDK project](07-command.md)
includes generated and runtime sources alongside any local native files. Use one static Main independent of the
project name. Use explicit namespace qualification and enable nullable annotations within sources that need them.

## 10. Tests

The [structure checks](08-tests.md#5-structure) compare inventory, imports and names.
Build the exit matrix in test/cases/exits.mjs, including break and continue through nested finalizers, with the SDK.

## 11. Ordinary managed forms at the last use

Make each choice on typed statements with the closed program in hand.
Keep operation and site numbers stable when omitting a node. The printer
may shorten a qualified type when selecting a name. Never edit rendered C#.
The following table records the outstanding cases at the start of this pass
and the required form. Parts 2–5 still govern identity, order and failure.

| Row | Existing limit | Required C# and evidence |
| --- | --- | --- |
| .NET memory | A read of an optional scalar can still allocate a cell. | Use the value directly where the connected uses only test or copy it. Keep an ordinary CLR owner for a retained location. No raw storage. |
| Forbidden names | The unsafe switch alone misses calls through managed APIs. | Keep the checked source and generated-output exclusions in part 8 for all ordinary builds, including installed clients. No new exception for a shorter form. |
| Usual forms | Even a closed optional integer can have a tag and a payload. | Choose `int?`, `HasValue` and a proved payload read for a scalar plus absence across compatible local and private direct-call uses. A field address, mutable or escaping arm, foreign signature, widening or unresolved use keeps the tagged representation throughout that connected component. |
| List or span | Projected reads can require a managed slice. | Use `T[]` for fixed storage, `List<T>` for compatible growth and `ReadOnlySpan<T>` for a call-bounded read. Use the shared storage group. Preserve a backing object for projected locations that require it. Never materialize an array to pass a span. |
| Loops | A bounded scan can lower to a condition flag plus a break in an endless loop. | Use a counted `for` when scan and sole exhaustion break head the body. Capture extent once. Advance the index at its old point, including on continue. Keep labels, steps, interrupted state and closing edges. Other loops keep the proved while or do test, or the ordered test inside the body. |
| Names and expressions | Generated counters and catch locals can hide a source name. Some copies survive to a scalar return. | Reserve generated locals actually needed by each routine. Suffix collisions only. Print the source operand at the sole adjacent use when no write, address, control transfer or change of evaluation intervenes. Return a final scalar expression directly with its check site. |
| Invisible releases | Eliding a task or a silent end can leave a surrounding region. | Remove vacated storage and empty cleanup regions. Preserve catches, selector resets, partial installs, every observable end and the relative order of errors. |
| Methods | Borrowed receivers with managed fields can still use a static helper. | Use a struct member for a direct unretained receiver represented by that struct. Keep explicit receivers for owner indirection, retained loans, release transfers and callable or public entry contracts. |
| Empty branches | A remaining negative arm may have a selector or passage test. | Omit effect-free empty choices. Invert the actual predicate for an isolated negative arm. Preserve reads with side effects and all failure bookkeeping. |
| Error locations | Physical braces and synthetic steps can advance a logical line past the source. | Map potentially failing operations and evaluated control expressions to their source. Restart the line after generated regions. Keep the checked-site table indexed by operation, with no empty pages. |
| Direct calls | A known target can still leave a copy of an unused callable. | Call a known body or the sole closed supplier directly. Drop unused plain descriptor copies only. Retain evaluations, environments, externally supplied choices and dispatch for a genuine choice. |
| Finished tasks | A private immediate callee can still have an unused Job wrapper. | Where every call is paired by the shared completion proof, emit the synchronous body under its source name. Preserve the wrapper for a program entry, dispatch, external entry or any ordinary call, including a saved task. |
| Runtime names | Even an imported, unobscured runtime type can be fully qualified. | Use the short spelling in generated routines with an import and an unambiguous name. Keep qualification across collisions, isolated namespaces and explicit boundary signatures. |

The first generated clients exposed a private dependency on a pending
action inside M0. A method that constructs a private environment, boxes
a view with a private action or calls a private release group stays with
that action in M0. Do not expand the visibility of the action.

A whole local list or map with plain item and key policies needs neither
a release instruction nor a storage finally. Keep explicit moves,
replacements, partial range cleanup and storage with an item policy.
A distributed scalar return may omit its slot when all touches form
adjacent store and return pairs. A pure operand copy may cross only
other independent pure copies to the immediate scalar expression.
Resolve imported identifiers individually inside constructed types too.

A typed use that the pass cannot account for excludes the substitution.
A missing shared fact does not authorize a second inference of ownership,
storage, readiness or failure in the backend.

## Public CLR signatures for 0.3.0

P means the public form of a component. For a C# caller report the first incompatible child with its path at the selected export under §8 (CSHARP_EXPORT). Part 06 covers the reverse direction at native calls.

| Tsonic | CLR form and direction | Lifetime and cost |
| --- | --- | --- |
| Numbers, boolean, Index, unknown | CLR scalar or object, both ways | Check the index bound. Copy bits, retain objects or convert tagged text once by length under part 6. |
| Text, optional values | string, nullable P | Copy text by length. Use null only for absence. |
| Class requiring @finish, directly or through owned fields | Refused | Export a wrapper that finishes the resource before returning. |
| Arrays, lists, data records and classes with public data only | P[], generated struct | Copy recursively, check extents and write back changes. Linear in contents. |
| Union | object with distinct CLR arm types | Test tag or type, copy the active arm. For colliding arms export two functions. |
| Slice input | ReadOnlySpan<P> or mutable Span<P> for synchronous compatible data without retention. Otherwise P[]. | Pass the actual span through synchronous users. For conversion copy in order, keep through completion and write mutable elements back before release. |
| Read result | Copy scalar, text or small data value | Convert before releasing inputs. No address leaves the wrapper. Use owned values for mutable results. |
| Map, Set | IReadOnlyDictionary<K,V>, IReadOnlySet<K> for read or owned inputs. Mutable inputs use ref Dictionary<K,V>, ref HashSet<K>. Dictionary<K,V>, HashSet<K> out. | Copy entries in enumeration order, linear expected cost. Import in the supplied order. Dictionary and HashSet make no order guarantee to an external caller. An array of entries carries order across that boundary. |
| Sequence, AsyncSequence | IEnumerable<P>, IAsyncEnumerable<P> out only | Each step copies the item. Dispose or DisposeAsync closes the cursor once. Accept arrays instead of input cursors. |
| Value class owning a drop hook or private state, no loans or mandatory finish | Sealed IDisposable handle as direct input or owned result | One typed native slot per live handle. Constant-time access. Move the payload on transfer. Explicit disposal runs its release policy. |
| Reference class | Sealed handle named for the source class, both ways | One handle per live identity. Borrow for a call or transfer the owner. IDisposable runs the same release as source scope exit. Constant time excluding cleanup. Use exported functions for operations. |
| Error | System.Exception | Copy message text in either direction. |
| Task | Task or Task<P> result | Keep imported loans through completion. Await before passing an input. A CLR ref requires proof of synchronous completion. |
| Function, interface | Immediate delegate input or consuming single-method delegate input | Root through use. End the consumed target once. Return data instead of a callable. |
| Shared, Weak, Atomic, Mutex | No copied representation | Export operations on an owning handle. A copy loses synchronization or identity. |
| Position, RegExp, Match, bare null | No standalone representation | Export offsets, pattern text or matched data. Use a nullable value for absence. |

Follow [shared part 24, Public type names](../../../../tsonic/spec/current/lld/24-native-targets.md#15-public-type-names).
Use `selection.names` for selected roots, first alias, structural codes and collision extensions. Keep declaration names for classes and interfaces,
qualify module conflicts by path and distinguish closed applications by code.
Use the selected alias or shared kind and code for structural definitions.
List each generated public type transitively under `types` with kind, parts, origin, other `aliases` as {instance,module,name} even for the same name in another root, qualified CLR `type` and `collided`. Omit private types.
Use Encoded_Cell and Encoded_Receive inside handles, so Cell keeps its name. Qualify a handle named Dispose under §6 to preserve the public Dispose method.

### Reference ownership

Only a top-level owned reference result or direct reference input crosses as a handle. Keep reference fields inside Tsonic. Expose operations as
module functions. A sealed handle has a private constructor. Its cell holds the managed identity. Acquire shared or exclusive access
before the call, retaining loans until completion. Pass a consumed owner only after all conversions succeed. Return a mutable replacement to the
caller even on a failing body. Transfer a task result only on successful conversion. Ordinary result cleanup continues to own failed conversions.

Index a weak handle by managed object identity. A transferred owner can return to the same handle. Guard lookup, loan counts and
transfer with one lock. Run no Tsonic cleanup under the lock. Dispose detaches the owner once and invokes its generated element release policy.
The caller must dispose a live owner. There is no finalizer running user code. A consumed handle rejects access until the owner returns. Only
libraries exposing reference handles need the registry.

### Single-owner value handles

Read `selection.contents.finish` before choosing a public form and
`selection.contents.containsLoan` before giving out a handle. Propagate
only hiding needs over shared owned edges. Keep one managed cell per handle.
The handle contains no public fields. It shares the lease protocol with reference handles. A read can coexist with reads. A mutable or consuming
call excludes all other access, including callback reentry and other threads.
Acquire every handle lease in order before allocating any converted argument cell. In `see(text, ticket)` a disposed ticket must leave no text cell.
Hold async loans through completion. Move only after conversion. Mutate the actual slot.

Move an owned argument out exactly once, leaving the old handle empty even on a failing call. An owned result initializes a fresh handle.
Keep value handles outside this registry. Reject access to an empty handle with ObjectDisposedException naming the class. Dispose detaches
a live payload once, vacates the slot and invokes the ordinary release policy outside the lock. A forgotten handle never runs its drop hook. No finalizer
executes user code. Use `using` at the caller.

Reject classes containing loans or requiring explicit finish. Keep the finish operation inside Tsonic. Reject nested owner handles in records,
collections and unions. Offer a separate handle or a snapshot instead.

## User build

The user supplies the SDK project and links native npm projects by path.
Part 7 checks restored inputs and records their identities and digests
in the manifest. Regenerate after changes. Compile source providers and
generated files together. A failure in generated code with unchanged
valid inputs is a defect in this target or its descriptions.
