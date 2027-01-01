# 1. Output

[Part 1a](01a-managed-forms.md) gives the local forms. [Part 8](08-tests.md#managed-output-checks) points to the source cases in the owning chapters.

## 1. Directory structure

Pair each TypeScript file under `src`, `command`, `host` and `reader` with
the same path in `design/lld`. Only the root `design.ts` belongs to the
skeleton alone. Use `tools/design` with the source selection
`compilers/csharp:src,command,host,reader` to check the declarations.

Check the remaining files against this list in both directions.
[Part 8](08-tests.md#1-files) gives each test folder its subject.

    runtime/
      Fault.cs
      async/
        AsyncSequence.cs
        Background.cs
        Closed.cs
        Imports.cs
        Native.cs
        Outcome.cs
        Publication.cs
        Registration.cs
        Sequence.cs
        Task.cs
        Wait.cs
      collections/
        Arrays.cs
        Fixed.cs
        Items.cs
        List.cs
        ManagedArrays.cs
        Slice.cs
        TextArrays.cs
      numbers/
        Number.cs
        NumberText.cs
        Scalar.cs
        SmallFloat.cs
      sharing/
        Bounded.cs
        Entry.cs
      storage/
        Binding.cs
        Block.cs
        Capacity.cs
        Foreign.cs
        ForeignValue.cs
        Handles.cs
        Interior.cs
        Loan.cs
        Managed.cs
        Pending.cs
        Place.cs
        Ref.cs
        ReferenceHandles.cs
        Word.cs
      text/
        Boundary.cs
        Format.cs
        Message.cs
        Scalars.cs
    reader/
      inspection/
        Fields.cs
      bytes.mjs
      packages/
        assets.cs
        assets.mjs
      tool.mjs
    build/
      binaries.mjs
      bootstrap.mjs
      build.mjs
      command-package.mjs
      native-command.mjs
      notices.mjs
      target.d.ts
      target.mjs
    test/
      architecture/
        dependencies.test.mjs
        managed.mjs
        managed.test.mjs
        native.json
        pending-handles.json
        pending.json
        raw.mjs
        rules.ts
        structure.test.mjs
      programs/
        applications.test.mjs
        cases/
          Machine.cs.in
          cases.test.mjs
          exits.mjs
          generated.test.mjs
          machine.test.mjs
          machine.tsonic.ts
          ticket.test.mjs
        readings/
          broker.mjs
          emit.mjs
          sizes.test.mjs
          sources.mjs
        checked.test.mjs
        control.test.mjs
        memory.test.mjs
        owners.test.mjs
        places.test.mjs
        entry.test.mjs
        generic-products.test.mjs
        one-definition.test.mjs
        nominal-members.test.mjs
        keywords.test.mjs
        programs.test.mjs
        suppliers.test.mjs
        union-storage.test.mjs
        workers.test.mjs
      command/
        command.test.mjs
        common-step.test.mjs
        event-offer.test.mjs
        inspection.test.mjs
        installation.test.mjs
        metadata.test.mjs
        native.test.mjs
        owners.test.mjs
        pointers.test.mjs
        projection.test.mjs
        providers.test.mjs
        runtime.test.mjs
        source-import.test.mjs
      cost/
        Measure.cs
        basics/
          Hand.cs
        cases.mjs
        cost.test.mjs
        growth/
          Hand.cs
        lists/
          Hand.cs
        operations/
          Hand.cs
        waits/
          Hand.cs
          clock.cs
      reader/
        client.mjs
        libraries.test.mjs
      runtime/
        Services.cs
        closing.test.mjs
        collections.test.mjs
        dispatcher.test.mjs
        probe.mjs
        runtime.test.mjs
        services.test.mjs
        values.test.mjs
        workers.test.mjs
      self/
        self.test.mjs
      support/
        Caller.cs
        CaseFrames.cs
        CaseProvider.cs
        adapter.mjs
        generated-program.mjs
        build.mjs
        direct.mjs
        executor.mjs
        locations.mjs
        project.mjs
        temporary.mjs

## 2. Imports

| Folder | May use |
| --- | --- |
| src/tree | |
| src/runtime | src/tree |
| src/printer | src/tree |
| src/layout | src/tree |
| src/selection | src/layout, src/tree |
| src/emit | src/layout, src/selection, src/tree |
| src/project | src/emit, src/layout, src/printer, src/runtime, src/selection, src/tree |
| src | src/layout, src/project, src/selection |
| reader/packages | |
| reader | reader/packages |
| host/backend | reader/packages |
| host | |
| command | reader, reader/packages, src, src/layout, src/project, src/selection |

The reader imports its own files, `@base/`, `@platform/` and exactly
`lang:attributes` and `lang:storage` for native declarations and replacement.

The program-reading folders may import `@source/facts` under the shared symbol rules and `lang:storage` for ownership transfers. These two entries match exact module names.

The import order is tree, runtime, printer, layout, selection, emit, project. Only the last four consume checked program facts. The command uses index.ts.
Layout owns validation and escaping of qualified CLR identifiers for both physical types and method references. Selection owns the mapping from checked declarations to suppliers. Options describe target choices. Layout and OutputNames give closed representations and bindings.
emitProject reserves methods before emitTypes and emitModule. startModule supplies the application entry. printModule renders a Tree.

## 3. What is read from Program

`emitCSharp` borrows `mut<Assembly>` for selection, consumes the options
on either outcome and lends only the selected program and facts to
`emitProject`. Publication allocates its stamps on the owning assembly.
See [the writer entry points](LLD.md#entry-points).

`externals(program)` gives one row per external id in program order. Read
`instance` and `source` from the declaring module and `name`, `declaringClass`
and `constructs` from the checked external. `externalTypes(program)` lists
external class ids with their originating instance, source and class name.
Suppliers use `id` unchanged and never parse it.
An embedded caller supplies each referenced source class by external id
and qualified CLR name. Use the command's declaration table. Reject an
empty id, malformed name or duplicate declaration before emission.
The command calls `emitProject` with its local options, retaining framework and package identities for the manifest. Neither emitter accesses files.
Project files are relative names and text, plus requests for the command to supply required runtime files. Identical input gives identical output.

## 4. Tree

The typed C# tree contains no checked operations. Layout supplies closed plain rows. Selection supplies the reached driver identities, closed actions and CLR bindings. The runtime printers consume these rows and symbols without importing layout, selection or Program. Native variables and closed signatures give operand and result types. Operator kinds fix precedence. Arguments
carry value, `in`, `ref` or `out`. Resolve names and access when reserving and filling declarations. Build typed blocks and choose transfers by
part 4 §8. A return in a local consumer stays a return. The C# compiler checks label visibility, uniqueness and protected regions when building the generated units. Test every jump form there.

## 5. Printer

Print explicit parentheses at equal precedence where reassociation changes evaluation. Use the active runtime import for unambiguous names, including list operations and nested type arguments. Keep explicit qualification for shadowed names. Omit the outer parentheses of a tag pattern in a condition or as an operand of `&&` or `||`. Preserve a grouped negative pattern with several alternatives. Qualify other framework names with `global::` and use assembly aliases
for competing native names. Escape controls, quotes and nonprinting units independently for C#, XML and JSON. Fix UTF-8, LF and invariant numbers.

Enable nullable annotations and flow checking in the generated sources.
Keep the caller, provider and runtime settings local to those sources.
The only project warning exception is CS8981 for preserved lowercase
identifiers. Leave unassigned storage, unused bindings and unreachable
code visible to the compiler.

## 6. Names

Follow the [shared output policy](../../../shared/design/hld/output.md).
Record exceptions here by rule, cause and measured count. No departure
has been approved for naming. The [baseline](01b-source-forms.md)
records open observations separately from accepted departures.

Keep installed aggregate layouts by TypeId for this emission. A recursive edge cannot expose an incomplete layout. Borrow field rows from the program
during selection. The printer shares local spellings, default declarations and module constant references within one output, indexed by native variable or
constant id. No name table survives into the next project.
Shapes borrows the selected module owners directly from OutputNames. Resolve native types, including nested arguments, when constructing
the closed type. Print and check the same spelling. Never link names by substitution in C# or a serialized signature. Refuse a missing owner.

Emit one C# file per contributing module at `generated/<package>/<source path>.cs`.
Use the logical path from shared, with safe relative components. Style each output component once. A path collision after native normalization changes only the colliding
leaf. Include declarations and closed applications in the file of their
definition or selected alias, even if it has no functions. A re-export changes
no owner.
Each directory supplies its namespace and each file with free members
supplies a static class. Use sorted static imports for simple calls and
qualify only conflicts. Use the same owner plan for callbacks, exports and
the entry. Put receiver methods in the single definition of their type. Only target support belongs in
`CompilerServices`, shapes without a source in `Layouts`.

Preserve declared aliases. Group nullable and non-null carriers before
reserving the alias. Shared Definitions.unionName supplies the payload
stem of an anonymous union. Add Optional for a single payload with
absence, then apply C# spelling. Assign declared names ahead of
anonymous layouts, including records without a source file. Bound
generated carrier and field stems to 96 Unicode scalars, leaving room
in the CLR identifier for a suffix. Use the closed
type's lower camel case spelling for a payload field. The same arm has
one spelling across all carriers that share its tag. Allocate suffixes
only for actual identifier collisions. Tags remain the numeric values
selected by shared. Names do not affect layout, narrowing or public
conversion methods.

Apply rules 1–4 and 17–18 before escaping C# keywords with @. The leading @ is
syntax only. Compare module names against methods, types and local names
by identifier, including when a value hides a module. Reserve authored names
before generated ones in each C# scope. Use shared plain stems when unique,
then the shared closed argument spelling for competing applications. Resolve
remaining conflicts in stable declaration order, skipping reserved siblings.
Allocate nested release and unwind policy names after product names.
A nested type hides a file alias even in a sibling policy's signature.
Use the file binding for the receiver allocation as for its declaration.
Select names from the ordered alternatives in the shared facts. Keep an
authored candidate in its selected style when C# permits it. Combine generated words
as camelCase for parameters and locals and PascalCase for members and
types. Prefer the destination, then a noun from the producing operation,
then the type, then the result of the operation. Try the next candidate
when a spelling conflicts. Reserve actual authored declarations before
any generated names and number only after exhausting the alternatives.
A cell that replaces a local is its only declaration and keeps the local's
reserved spelling. Only a cell beside a formal needs a distinct name. Start
with the parameter name followed by Cell and reserve it in the same plan.
An implicit copy uses the shared name derived from its closed owner.
For an additional save of count use count_2. Two generated counters become
counter_1 and counter_2. One stays counter. Use shared value suggestions for
bindings and stored expressions, and purpose for target-only storage such as
the executor. Reuse the spelling everywhere a symbol appears. No name carries
a worker number, absolute path, digest or storage index.

Keep a single read at its use when its source is unchanged and the move
preserves order, trapping, lifetime and evaluation count. Retain storage for
a changed value, a durable reference, cleanup or a suspension. A typed local
needs no cast around a literal already implicitly convertible there. Preserve
overload resolution and the selected arithmetic width in other contexts.
A scalar local initialization may use an implicit widening conversion when
the operand type, conversion and result are identical to the explicit form.
For an ordinary numeric update with no intervening emitted statements,
C# evaluation of the left operand snapshots the old value before the right.
Keep the separate snapshot when the right operand needs a statement or
the old value needs its own location.

Use foreach over an owned synchronous producer when the native cursor
can transfer its one claim to the enumerator, the item can be a readonly
iteration variable, and no selected transfer must run at the request or
close. This consumes the cursor. Only a traversal which rereads a collection
requires that collection to stay unchanged. Preserve explicit close work,
borrowed places, mutable items and suspended cleanup in their own form.

A native header preserves the source initial value, test and step. It does
not require the optional proof of a numeric range. Emit a literal predicate
once. A computed predicate still runs for its effects, even if the branch
is fixed. When a cleanup step or suffix emits no work, omit its unreachable
fault handler. Outer close translation and all following actions stay in place.

Print a direct counted loop with a C# for header when initialization,
condition and advance each fit the header and no cleanup, suspension or
transfer must intervene. A local continue reaches a header advance through
the native loop. A continue crossing an inner loop still needs an explicit
destination before the advance. Keep compound updates on ordinary scalar locals.
At a call use a stable field ref or a constant directly when the
compiler-created binding exists only for that operand. Retain selector
evaluation, explicit copies, captures, escaping refs and every end.
For generated locals prefer a legal unescaped suggestion to a reserved
word. Preserve the source spelling of an authored keyword.

Keep the native unsigned selector when its type is already `uint`.
A signed index still needs conversion for the unsigned comparison.
Carry the index type separately from the collection and the element.
Read it from the selected cursor, saved binding or numeric literal.
Generated rest cursors, ordinal positions and normalized counts are
unsigned. A retained projection uses the same coordinate and conversion
as the original element access.
Never evaluate a destination twice or change overflow checks. Group by
precedence and retain parentheses that determine the selected operation.
Separate methods with a blank line. Use the runtime import for unambiguous
names and keep accurate source lines at calls and failing operations.
Preserve declaration comments supplied by the shared program.

Put method attributes on their own lines above the signature. Break the
fully qualified inlining hint at its argument. An attribute on an input
stays attached to that input. Measure the signature independently, so
an optimization hint cannot force a short parameter list onto new lines.

Keep a routine declaration on one line when the complete header fits
in 120 columns. Otherwise break after the opening parenthesis and put
each formal on its own continuation line. Keep modifiers, attributes
and type arguments with their formal, and constraints and constructor
initializers after the closing parenthesis. Use the same layout for a
generated helper signature. Preserve line comments as hard breaks.
Use the same parameter boundaries for a local function and for a call
that supplies a declaration, assignment, condition, return or standalone
statement. Include indentation, the enclosing statement and any task
retention suffix when deciding whether it fits. Render a nested operand
with its original precedence and evaluation order. A compact block
candidate stays flat until the block printer decides whether it fits.
Print an otherwise unadorned alternative containing only a branch as
`else if` at the current indentation. Keep the block for a label,
a continuation target, a note, an extra statement or a protected scope.
Preserve both branches and their original source mappings. A type test
with a statically known answer still evaluates its operand once. When
control has already chosen the only reachable path, drop the unused
Boolean literal.

Measure expressions in their statement context. When a choice does
not fit, align its two alternatives below the condition, preserving
both ref markers for a ref choice. For a chain of the same lazy Boolean
operation, continue below the preceding operator. Keep parentheses
required by a different precedence or grouping. Split wide union
initializers at the tag and data members. Use the same layout at a
return, declaration, assignment and inside an alternative. Break a
wide conversion switch by arm in tag order. Never split a literal,
inspect the emitted spelling for operators or change evaluation.
In a public union value switch, put each alternative and the fallback
on its own line in tag order.

A static member such as a union's `Absent` needs a type name that resolves
in expression position. Check enclosing and imported methods as well as
local names. An ordinary type position can still use the short spelling.

Keep a list factory attached to its construction receiver until generic
binders have been selected. For a shared list of `T`, both the receiver and
its initial value use the same open element and storage policy. This also
applies to an initially empty list whose items are installed in steps.

For a dense constant backed by a CLR array, pass one typed array initializer
to `ListBlock.Adopt`. Keep the checked element order. No chained calls,
intermediate block or second copy. Inline and sparse constants keep their
own extent and initial writes.

Initialize constants from known values and runtime storage before user code, independently of C# static constructor order.

Use the auto-generated header. Only the compiler's Command.csproj disables EnableTrimAnalyzer, EnableAotAnalyzer and EnableSingleFileAnalyzer. These Roslyn passes duplicate expensive analysis
of closed generated code. Preserve the IL checks at NativeAOT publication and all ordinary compiler diagnostics. New project instructions explain
these settings. Existing projects retain their analyzer choices.

Preserve the authored binding name. Attach sites from declarations,
events, faults and cleanup actions to their native expressions and statements.

Keep authored names on public types, fields, methods and export parameters. In each routine allocate identifiers across nested scopes together. Count catch variables,
wait results and flags too. A source variable called failure must survive a cleanup catch.
Reserve generated storage members in the internal type and field name allocators. Give a generated storage method a suffix if its name would equal the declaring type. No storage type has a method for replacement: the writer ends the old value in a `try` and installs the new one in its `finally`. Keep public names unchanged.
Compare internal member signatures after specialization, including the
receiver's CLR type. If another instance already occupies a signature,
use the ordinary separately named static body for that instance.
Use @ only in C# syntax. Compare and publish CLR names without it. Encode nonidentifiers and the reserved Encoded_ prefix
as Encoded followed by decimal scalars prefixed by underscores. Use Encoded_ArgN only for an unnamed input.
When a property would have its enclosing type's name, use Encoded_Field and the same scalar suffix. Test event with a field event.
In Exports.cs keep public declarations in the export namespace. Forward arguments and refs in one expression to internal ExportCalls.Encoded_CallN
in Tsonic.Generated. Put all conversion bodies and projection helpers there.
Qualify references across these namespaces. A public Text, CompilerServices or Projection0 then keeps its name without hiding internal types. Relocate both namespaces
together in the embedded reader and case batches. Test Text with a string field.

Pass prepared strings in order to string.Concat. Use typed formatting
for characters, booleans, floating point values and integers. Preserve
the selected source type. A single string is already the result.

Keep the selected source positions in the compiler. One internal writer
decision governs both debugger directives and runtime locations. It is off
by default. Emit no `#line`, site identifier, source location or lookup
table. Keep compiler diagnostics separate from generated runtime messages.
A bounds check, conversion failure and authored throw still produce the
same catchable fault and execute the same cleanup in the same order.
A runtime operation takes its location as an optional final argument.
When present, use a single escaped literal of the selected path, one-based
line and column. Keep the first origin through rethrow. The program never
parses or looks up a site. C# diagnostics refer to the generated code.
Do not promise source lines in native stack
traces. Capture the language message independently of debug symbols.

Use the package components as namespaces. For example, @acme/my-lib
uses acme.my_lib and text/parse.ts exposes acme.my_lib.text.parse.parseFunc.
Each directory adds its own component. Preserve type spelling, escape
keywords and remove the package scope marker before forming identifiers.
Use Unnamed for the unnamed library. Use a distinguishing source word
for package collisions or report both identities with CSHARP_EXPORT.
Bind the manifest, client, entry and implementations to the same plan.
A private implementation behind a converting public wrapper uses the
inner namespace of the package to avoid declaring the same CLR type
twice. Reserve authored directories first. Use a free name for inner.
Without public wrappers emit no extra namespace.
Include part 5’s Host in this namespace only where required.

## 7. Runtime

Keep runtime types in Tsonic.Runtime and support in Tsonic.Generated.
Place user products in the directory namespace of their definition.
Qualify any type hidden by an authored name. Preserve Socket, Registration,
Block, Text, List, Task and String even when the runtime needs those names.
Keep a source declaration or binding of Text in its own scope.
Qualify hidden runtime names through
TsonicRuntime when that alias is available. A local collision still needs
an unambiguous path. Use the ordinary negation expression for a reversed
condition. Its operand printer owns the grouping of the test.
Select runtime files from the actual operations, closed fields and nested
type arguments. Import `Tsonic.Runtime` only for files in that namespace. The native contract belongs to `Tsonic.Native` and can be the only selected file. Record the transitive file set in the build output. Follow
[part 11](11-machine.md) for managed carriers. A class name alone never
requests a runtime file.

## 8. Selection

1. Call `select(assembly, choices)` once under [the selection contract](../../../shared/design/lld/program/targets/publication/select.ts).
   Pass no choices for an application. Keep library requests in order.
   Report the first SelectionIssue with its supplied position or whole request.
   Preserve ApplicationChoices, NoLibraryEntry, InvalidId, InvalidRoot,
   Missing, Ambiguous and Repeated, including a repeated name across id and name requests.
2. Schedule `selection.facts.demand` by subject, reason and exporting
   home, preserving first sites. Use `facts.entries`, `index`, `bodies`,
   `kernels`, `contents`, `names`, `outside`, `dispatch`, `driver` and
   `attributes` for selection-wide obligations. Every distinct reached
   host number gets one definition. Operands and effects come from the
   [selected body](LLD.md#body-and-native-tree) alone. Omit the language
   module only for empty packageInstance, name and displayPath together.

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

Use the published instance id, owner module, name and first request
origin for a made copy. Test `made()` before asking for a declaration.
Its key has the copied type as owner and no function arguments or quotes.
Reserve the method just like a written body. Never look up a source
attribute, constructor, external or export for a missing declaration.

For `export {f as g}` in api.ts expose `Api.g()`. Keep distinct origins through native sharing. Locate a refused projection with
`siteOf(program, entry.origin)` from the selection, even for a
re-export. Keep the parameter and field path in the message. Never substitute the instance, type, parameter or field origin for the selected value's site. Return no files on refusal.

## 9. Files of a build

Under the selected output folder, normally `out/csharp/`, the design writes

    .tsonic
    manifest.json
    generated/
        Start.cs                 application only
        Exports.cs               library only
        Messages.cs              fixed language faults when needed
        <package>/<path>.cs      module methods and types
        CompilerServices.cs      shared target helpers when used
        Layouts.cs               unowned shapes and inline storage
        Data<ordinal>.cs         constants and source locations
    runtime/                     selected C# runtime sources in their subfolders

The shared command owns `.tsonic` and replacement. The manifest contains
`target`, `program` with version, `profile` (net11.0), evaluated framework,
SDK and reference pack, `start` (null for a library),
`files`, `exports` in request order, `types`, `packages` and reference identities
and content digests per part 7. Record each export’s root (instance and module), name, CLR owner, method, wait and failure flags. Record `executor` on each export
as the qualified CLR type of its first parameter when demanded, otherwise null.
Read its signature in Exports.cs.
Use stable relative paths without timestamps, installation prefixes or SDK products.

This is the whole output. A project in memory represents these files. The user's [SDK project](07-command.md)
includes generated and runtime sources alongside any local native files. Use one static Main independent of the
project name. Use explicit namespace qualification and enable nullable annotations within sources that need them.

## 10. Tests

The [structure checks](08-tests.md#5-structure) compare inventory, imports and names.
Build the exit matrix in test/programs/cases/exits.mjs, including break and continue through nested finalizers, with the SDK.

## 11. Ordinary managed forms at the last use

[Managed forms](01a-managed-forms.md) defines the final choices and their limits for this tree.

## Public CLR signatures for 0.3.0

P means the public form of a component. For a C# caller report the first incompatible child with its path at the selected export under §8 (CSHARP_EXPORT). Part 06 covers the reverse direction at native calls.

| Tsonic | CLR form and direction | Lifetime and cost |
| --- | --- | --- |
| Numbers and boolean | CLR scalar, both ways | Keep the exact value, width and signedness. |
| Strings, optional values | string, nullable P | Validate native input once and pass the reference. Use null only for absence. |
| Class requiring @finish, directly or through owned fields | Refused | Export a wrapper that finishes the resource before returning. |
| Arrays, lists, data records and classes with public data only | P[], generated struct | Copy recursively, check extents and write back changes. Linear in contents. |
| Union | Public typed union for disjoint, unambiguous, freely transferable CLR arms | Convert just the active arm. Preserve its tag when handout would expose ownership or the CLR types overlap. Use distinct exports when there is no lossless public form. |
| Slice input | ReadOnlySpan<P> or mutable Span<P> for synchronous compatible data without retention. Otherwise P[]. | Pass the actual span through synchronous users. For conversion copy in order, keep through completion and write mutable elements back before release. |
| Read result | Copy scalar, text or small data value | Convert before releasing inputs. No address leaves the wrapper. Use owned values for mutable results. |
| Package class | The class rules below | Keep the declared identity and all component obligations. |
| Sequence, AsyncSequence | IEnumerable<P>, IAsyncEnumerable<P> out only | Each step copies the item. Dispose or DisposeAsync closes the cursor once. Accept arrays instead of input cursors. |
| Value class owning a drop hook or private state, no loans or mandatory finish | Sealed IDisposable handle as direct input or owned result | One typed native slot per live handle. Constant-time access. Move the payload on transfer. Explicit disposal runs its release policy. |
| Reference class | Sealed handle named for the source class, both ways | One handle per live identity. Borrow for a call or transfer the owner. IDisposable runs the same release as source scope exit. Constant time excluding cleanup. Use exported functions for operations. |
| Error | System.Exception | Copy message text in either direction. |
| Task | Task or Task<P> result | Keep imported loans through completion. Await before passing an input. A CLR ref requires proof of synchronous completion. |
| Function, interface | Immediate delegate input or consuming single-method delegate input | Root through use. End the consumed target once. Return data instead of a callable. |
| Bare null | No standalone representation | Use a nullable value for absence. |

Follow [the public names](../../../shared/design/lld/program/rows/demand.ts).
Use `selection.facts.names` for selected roots, first alias, structural codes and collision extensions. Keep declaration names for classes and interfaces,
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

Use the [shared contents decisions](LLD.md#shared-storage-decisions)
and `facts.contents.containsLoan` before publishing a handle. Keep one
managed cell per handle. The handle contains no public fields. It shares
the lease protocol with reference handles. A read can coexist with reads.
A mutable or consuming call excludes every other access, including reentry.

The exclusion also applies across threads.
Acquire every handle lease in order before allocating any converted argument cell. In `see(text, ticket)` a disposed ticket must leave no text cell.
Hold async loans through completion. Move only after conversion. Mutate the actual slot.

Move an owned argument out exactly once, leaving the old handle empty even on a failing call. An owned result initializes a fresh handle.
Keep value handles outside this registry. Reject access to an empty handle with ObjectDisposedException naming the class. Dispose detaches
a live payload once, vacates the slot and invokes the ordinary release policy outside the lock. A forgotten handle never runs its drop hook. No finalizer
executes user code. Use `using` at the caller.

Reject classes containing loans or requiring explicit finish. Keep the finish operation inside Tsonic. Reject nested owner handles in records,
collections and unions. Offer a separate handle or a snapshot instead.

## User build

The user supplies the SDK project and links native npm projects by path. Part 7 checks restored inputs and records their identities and digests
in the manifest. Regenerate after changes. Compile source providers and
generated files together. A failure in generated code with unchanged
valid inputs is a defect in this target or its descriptions.

Write an escaped string literal directly at its use. CLR literals
already have stable backing. No second table of static fields is needed.
Omit a final bare return at the outer end of a direct void method when
there is no comment on the return. Keep all value returns, early exits,
cleanup transfers and task and iterator completions.

### Source comments

Shared selects the comments that belong to each source site. Keep those of emitted declarations, fields, parameters and statements on the corresponding C# tree nodes. A statement lowered to several statements carries its leading comments once at the beginning and its trailing comments once at the end. Keep commented nodes visible when forming an abbreviated statement or a loop header. The printer writes C# line comments with the surrounding indentation. Use documentation comments at declarations where C# accepts them. Omit tool directives in shared. A comment can never supply a C# directive, change a line mapping or affect an evaluation.

### Uniform generic inputs under rule 62

For an ordinary open read, use one readonly reference parameter across
scalar and inline record applications. Use C#'s implicit temporary for
a value argument. A fixed scalar in the same signature stays a value.
Preserve owned arguments, explicit input copies, writable locations,
retained loans and the native return convention. Choose the signature
before requesting refinement and install it only on a shared definition.
This holds for the methods of a generic class as well:
`internal void Append(in T1 key, T2 value, Placement place)`.

### Receiver definitions under rules 19, 21 and 62

A closed argument can distinguish two applications even if no field
stores it. Keep such arguments in the declaration and name their actual
CLR types at use sites. Select the layouts used only in those type
arguments as dependencies of the owner.

Keep an ordinary method on its generic value type. Compare selected
members by declaration and shared routine group. Demand of a method
by just one application does not require an additional type. A second
incompatible implementation of the same member requires a split.
Use the open self type for the receiver and for each matching occurrence
in the member signature. A matching closed type alone proves nothing.

### Records and containers in generic definitions under rule 62

A record type with a generic alias is a generic struct. The alias
declares its parameters, and every closed record that applies the alias
supplies the arguments:

    type Row<K, V> = { key: K; value: V };      internal struct Row<T1, T2>
                                                {
                                                    internal T1 _key;
                                                    internal T2 _value;
                                                }

Shared gives the alias and the arguments of a closed record. A record
without an alias, or with only one application, keeps the name of its
fields. Classes and records use the same application, so that a nested
occurrence such as `Map<K, Row<K, V>>` needs no further rule.

A `Block<T>` and an `UnsafeCell<T>` are native generic types. A field
`Block<Row<K, V>>` depends on the family of `Row` and is written
`Block<Row<T1, T2>>`. An atomic word has another native form for a
boolean and for a pointer. It stays closed.

A type parameter as the type of a field accepts scalars, strings, their
optionals and every struct whose end has nothing to do. Assignment
replaces such a value without a further step. A value with an end needs
the item policy of its parameter.

### Partial specialization under rule 62

Within each final routine group, compare type identities at the
original parameter positions. Only the positions that vary become
method parameters. A constant position retains its selected type
and storage policy, including when its actual happens to equal an
argument at another position. Project the same positions at direct
calls and at forwarded open calls. Derive owner parameters separately
from the nominal family.

### Dependent nominal layouts under rule 62

Match a nested application to its declared constructor and argument
positions recursively. Keep the exact closed occurrence for the native
layout choice. Before allocating names, let shared propagate native
family splits through the selected fields. Admit the enclosing form only
when every dependent open layout has a usable declaration. A member or
routine can then spell a nested type using the selected family's name
and its own binders. A closed argument in a nested application retains
the selected CLR spelling even when another argument has the same type.

For a partially specialized owner, keep fixed field types concrete.
Constructor arguments, nested applications, receiver methods and
policy constraints project the same varying owner positions. Compare
closed source type identities before choosing the printed arguments.
A spelling shared by two source types is insufficient to fix a binder.

A selected witness for an interface requirement is different from
a call of a fixed routine. Carry the requirement's occurrence through
the native call tree. A witness whose receiver has no matching native
constraint must retain its closed dispatch and force a separate body.
A stored union descriptor cannot stand in for a value parameter.

### Policy dependencies of nominal members

A selected member can mention another nominal application only in its
result, inputs or locals. Match those occurrences just as for a field.
Retain the match for the member body. Only an inline field contributes
a storage edge. A constructor or method signature is not such an edge.
The same member must agree on every application where it is demanded.
Absence of demand supplies no competing implementation.

Lift a nested collection policy through each enclosing declaration by
its source parameter position. Reuse the same policy for repeated uses
of a binder. A fixed argument keeps its selected policy. The order of
policies on a declaration is independent of which member first required
them. Supply the enclosing binders and policies at each open helper call.
Keep a closed application when a varying argument would require a
different nested declaration or an unavailable policy. Continue to check
the selected release and native passing conventions independently.

### Lifetimes of indexed results

A reference into the backing array of a growable list survives the
parameter slot of the list. The selected Tsonic origin still governs
the loan. For the CLR signature mark by-reference inputs scoped when
every returned reference selects an array element or forwards a direct
call with this same guarantee. Begin with element references, so a
cycle of calls cannot prove its own guarantee. A byref local preserves
the reference only with a single initializer and no ref reassignment.
Preserve checked reads.

Such a result can leave a struct instance method. A reference to the
struct's own inline storage still needs an explicit unscoped receiver.
Use the extension form where its receiver and generic constraints can
be expressed. The extension declares the original owner binders and
constraints. Infer them from the receiver at the call. Never relax the
CLR escape checks.

### Native requirement calls under rule 62

A shared routine calls an interface requirement through the corresponding
value parameter with a struct constraint. Preserve the selected passing
form. A writable receiver uses an ordinary instance member. A readonly
receiver that would incur a defensive copy uses one static abstract
member with an explicit readonly self parameter. Its implementation
forwards to the selected readonly method. No interface object, heap
allocation or dynamic target lookup is required.

Use the selected contract, member and receiver positions to group calls.
Compare native signatures before admitting a group. An implementation
must have every member used by the group. Keep incompatible groups
concrete. Emit a constraint only for a varying receiver. Forward its
obligations through open applications. Emit only the interfaces and
implementations required by surviving generic routines.

The CLR member signature has no failure mode. A selected failure keeps
its local cleanup and handler. Where shared proves a newly fallible
open call has only direct propagation, let the exception leave that
call naturally. A closed total witness needs no synthetic handler.

### Receiver names and storage members

Check an ordinary member name against the final declaration stem of
its owner after reducing namespace qualifiers and type applications.
Reserve unaffected authored names first. Use the source collision rule
for a conflict and keep all overloads of that member under one name.

Reserve the actual erased signature of a helper. A value method sharing
only its name remains an ordinary instance method, including a method
selected by an interface bound. Implement the static storage policy
explicitly. Neither the compiler nor a client calls those two methods
except through the policy constraint.

### Physical dependencies and nominal arguments

A field and a generic argument impose different dependencies. Complete
the physical field walk before selecting declarations mentioned only by
the written type arguments. An ID parameterized by its own enclosing
record introduces no recursive physical storage. Traverse every emitted
argument transitively, even when its layout has no other use.

A constructed CLR value type must also load successfully. Walk the
physical edges of every inline field and union arm, including anonymous
carriers. Add an argument edge only for a parameter actually written on
a selected generic value. Determine those parameters after comparing
members and resolving dependencies. A rejected family or a fixed
parameter cannot introduce a CLR loading edge. Recheck the partition
when a loading constraint removes applications.

A cycle through a phantom argument can be broken at the stored field.
Keep the generic type on parameters, results, locals and unrelated
fields. On the cycle alone, a record of fixed, owned scalar fields with
no lifetime duties may store those same fields in a non-generic readonly
struct. Declare it beside the argument's row under the visible source
alias, otherwise the row and class names together. Convert in either
direction by copying the fields in declaration order. No user constructor,
allocation, unsafe access or new ownership action is involved.

A product needed only as a type argument can have unassigned members.
Use value properties for plain unaddressed fields, including a word with
no live atomic operation. Keep actual storage for any member that needs
an address, layout, attribute or end operation.

Only direct fields and union payloads proven to permit a value transfer
may change representation. A required address, a dependent layout or
an intervening generic argument cannot use a conversion. A loading cycle
left after these cuts keeps its affected application concrete. Siblings
outside that cycle remain eligible to share.

A shared layout key can also describe a union. Read class arguments only
after establishing that the declaration is a class. Union members belong
to the union layout and do not form a class argument list.

### Authored methods and storage operations

An authored ordinary method keeps its instance receiver and name when
its signature would otherwise collide with the writer's parameterless
storage operations. Choose the storage names once per emitted record
declaration. Reserve the same names for its fields and use them at every
move, copy and end, including in generated adapters and enclosing fields.
An overload with arguments can coexist with the ordinary storage names.
Explicit implementations of StoredValue use the selected operations.
A reference describes a place. Only the access selected for its use may
request a copy or move.

### Cleanup at a type parameter

Separate the actual arguments of a nominal layout and of a routine, in
declaration order, by one question: whether the end of the value has
something to do, in the program or on the platform. The release itself is
a call of the selected item policy, so that all types with such an end
share one definition. Native storage
operations remain the responsibility of the selected item policy. Only
join compatible path sequences subject to the existing physical, calling
and bound checks. Pass each remaining split through shared refinement so
nested layouts and callers respect it.

### Nominal owner of a shared application

A generic record has the name and source module of the class declaration
that owns its type parameters. A local alias for one closed application
does not own the shared declaration. Resolve that home once for the
declaration and for every reference, including an open reference in a
routine signature or nested field. A separate concrete application may
keep the name of its closed alias.

### Constructing unions and wrapping argument lists

Place construction of a present union arm on the destination value
type. A unique, concrete CLR arm admits an implicit conversion. Use a
named static factory for an interface arm or if different source arms
have the same CLR type. Both forms set the selected tag and initialize
only the active payload, with exactly the same storage and ownership.
An absent value still has the zero representation.

Omit the union name at a typed assignment, return or unambiguous
ordinary call. Retain the destination at sites where inference, overload
choice or further operations require the union as an expression. Ensure
a default arm value stays present. Evaluation order, transfers and
cleanup belong to the selected expression and cannot change here.

If a parameter or argument list exceeds the line limit, put it on a
single indented continuation when that fits. Otherwise use one line
per argument. Measure the closing delimiter and suffix as well.

### Direct reference names

Use the original local in place of a generated writable reference that
only renames it. Keep both names if either reference can be rebound.
Ordinary writes through the reference do not change its identity.
Preserve authored bindings, comments, captures, projections, backing
storage, materializations and every initializer with observable work.

### Type declarations and same-name imports

Allocate an authored type name in the namespace of its source directory.
Two modules in different namespaces can declare the same simple name.
Within a namespace a type has priority over the file's function container.
Use the file stem plus Functions for that container on collision. Preserve
the logical layout key for lookup across translation units.

Resolve each reference in the consuming file. Prefer the local type, then
an explicit source alias. For ambiguous imports use a distinguishing
namespace component or qualification. Use the same name resolution for
constructors, type arguments, policies and storage members. Emit aliases
against declarations, never against a different file's local spelling.

## Saved operands and declaration identity

A selected operand can carry its source's suggested name without declaring
that name. A saved reference to a stable local uses that local
directly when both addresses remain identical and neither binding is
reassigned by reference. A readonly alias may reuse an equally readonly
home. Keep distinct access modes and scoped lifetime boundaries.
Preserve authored declarations and comments.

When an initializer or store still exceeds the line limit after formatting
its operands, put the value on one indented continuation when it fits
there. A long for header can break between its three clauses.

Use separate internal keys for homonyms in different namespaces. Include
layouts without a source file in the type names of `Tsonic.Generated`.
A file importing both that namespace and an authored homonym needs
the same ambiguity check as a file importing two authored types. A support
file can see a declaration from the root namespace and one from a library
at the same time. Import each displaced key from its declaring namespace,
including the root, so the spelling of the first declaration cannot capture
the second.

For a remaining conflict use the selected application name when it
distinguishes the type. Otherwise try the defining file and then the
nearest enclosing directory words. Keep every authored stem available
before choosing one of these names. A number only resolves a collision
left after these choices. The support alias and any declaration that
still conflicts locally use the same distinguishing name.

Keep a referenced type separate from punctuation, even in an array
allocation, a slice cast, an inline initializer, a cleanup call or a
projection through a loan. Resolve that type in the same file as its
declaration or use. The local variable and its allocation must use the
same binding for the element type.

### Member signatures and local transfers under rule 62

A common selected body can serve two nominal applications only if the native
passing conventions agree. Include each read union's whole or descriptor
form in the corresponding constructor or method comparison. Use the same
selected supplies and field cells as the declaration and the caller.
Different bodies may still join on disjoint members.

Carry the declared open type of a local into its temporary on a pending
return. A transfer from a bare parameter in a nominal member takes and
clears the home just as in an ordinary generic routine. Use one local
transfer helper for those moves. A constructed type retains its own
operation.
