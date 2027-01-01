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

### A statement is written once

No pass corrects statements or expressions that are already in the tree. What a statement needs to know is decided before it is written, from the selected body, or recorded while its parts are written.

| Question | Answer |
| --- | --- |
| Where does the result of a protected call go? | The writer of a use knows the home of its result: the home that shared selected, or the local that this call initializes. If the home has exactly the type of the call, the protected block assigns it: `uint n; try { n = Read(); }`. There is no second local. Otherwise the result gets its own local, and the conversion follows. |
| Do two protected calls share one `try`? | The block remembers its last protected call with the cleanup that its failure enters. The next call joins it when shared reports the same cleanup (`sameResidual`). Any other statement, a comment or a blank line of the source, and the label for `continue` end this. A declaration without a value only moves in front. |
| Does the body of an arm need braces? | The block records whether it holds a declaration or a nested statement. |
| Does a loop become `for (…; …; …)`? | The selected loop says so: its first statement declares one number, its step only assigns that number, each is one statement in C#, and the number is not captured. |
| Is a conditional home declared? | The local records its first read or write. |
| Which guards exist? | Shared gives only those that a cleanup of this body tests. |
| A place is read as `ref` and is needed as a loan later | The local keeps the expression of its place. The printer declares the loan under the name of the local when one was taken. |

A function enters the tree when its signature is final. This needs all bodies for two questions. A function that returns a reference can stay a member, and its inputs can be `scoped`, when every returned reference lies in an array. Each body records its returned references; a call counts when the called function has the same property. A member belongs to the file of its struct, and a local function to the file of the function around it.

The printer, and only the printer, walks over the finished tree.

## 5. Printer

Print explicit parentheses at equal precedence where reassociation changes evaluation. Use the active runtime import for unambiguous names, including list operations and nested type arguments. Keep explicit qualification for shadowed names. Omit the outer parentheses of a tag pattern in a condition or as an operand of `&&` or `||`. Preserve a grouped negative pattern with several alternatives. Qualify other framework names with `global::` and use assembly aliases
for competing native names. Escape controls, quotes and nonprinting units independently for C#, XML and JSON. Fix UTF-8, LF and invariant numbers.

Enable nullable annotations and flow checking in the generated sources.
Keep the caller, provider and runtime settings local to those sources.
The only project warning exception is CS8981 for preserved lowercase
identifiers. Leave unassigned storage, unused bindings and unreachable
code visible to the compiler. One struct can be exempt: a program can use a
type without ever constructing it, as a listener of a registry that gets no
listener, or the element type of a list that stays empty. Its fields then have
no assignment, and the warning CS0649 is switched off around this one struct
only. The fields stay fields. They do not become properties for this reason.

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

### One declaration for each generic class under rule 62

A generic class or generic record has one C# declaration with all its parameters, also if the program applies it once. No argument, end, copy, constructor or loading cycle splits it. Read the body to write from `groups.written` and every field, binding, call and result with its declared type. A parameter is known by its declaration, never by comparing closed types.

    internal struct Map<K, V, KItems, VItems>
        where KItems : struct, Items<K>, KeyWork<K>
        where VItems : struct, Items<V>

**Parameters.** They stand in the order of the source under the names of the source. A closed application writes the native type that the argument has in an ordinary slot: `int`, `string`, a struct, `Owner` for a shared object. A parameter that no field stores stays in the list.

**Policies.** A parameter has at most one policy parameter, named after it with `Items`. It is present if a method of the class ends, copies or compares values of that parameter, or hands the parameter to a declaration that needs a policy. Its constraints are the interfaces that these methods use. An argument supplies one struct that implements all of them: `PlainItems<T>`, `StoredItems<T>` or a generated one. A policy is a struct, so the .NET compilers resolve each call and remove an end without work. An end that fails throws, and the signature does not change.

**Work chosen by a type.** When the calls at one site of the written body go to different method bodies, the site calls a static member of the policy. Shared supplies the site and the selected bodies. The generated policy of each argument forwards to its body:

    internal interface KeyWork<T> { static abstract uint Hash(in T key); }
    internal readonly struct TextKeys : Items<string>, KeyWork<string>
    {
        public static uint Hash(in string key) => Hashing.HashText(key);
    }

**Fields whose native type depends on the argument.** An atomic word is an `int` for a number and an `object` for a reference, and C# has no associated types. Such a field gets a type parameter of its own after the policies, named after the field: `struct Atomic<T, TWord>`. Its operations are members of the policy. This also covers a field `F<T>` of a class with a type function as parameter. Such a field can have something to end, so it gets a policy as well: `struct Queue<F, FItems, TEntries, TEntriesItems>`.

**Loans of a type argument.** A declaration lends the value of its parameter as a whole: `Cell<T>.get(): borrow<T>` gives a `Loan<Maybe<WaitSet>>` for `T = WaitSet | null`, and a `Loan<Binding>` for a function value. Ordinary code lends `T | null` as a reference to the `T` or as no reference. So a caller goes one step further at the place where it takes the result, and that step gives no reference while the value is absent:

    Loan<Maybe<WaitSet>> held = gate.Deref();
    Loan<WaitSet> current = Loan.Field(held, static place => ref Maybe.Reach(ref place.Value));

**Inputs.** An ordinary read of a parameter type is an `in` parameter for every argument: `internal void Append(in K key, V value, Placement place)`. A fixed scalar in the same signature stays a value. Keep owned arguments, explicit copies, writable places, retained loans and the native return form. Use the open self type for the receiver and for each matching occurrence in the signature.

**Second bodies of one method.** They follow the five reasons of rule 62. A body that needs a fixed argument is a static method of the function container of the module whose first input names that application. A second constructor body is a static factory. One limit of C# has a key of its own: an end that waits, because `Items.Release` is synchronous.

### How a generic definition gets its types

**One rule for every spelling.** The native type of a closed application equals the native type of the open form with its arguments put in:

    Spell(List<Row<string, uint32>>)  ==  Spell(List<Row<K, V>>) with K = string, V = uint
    ListBlock<Row<string, uint, PlainItems<string>, PlainItems<uint>>, StoredItems<Row<string, uint, …>>>

So one function spells both, and a generic body and its closed callers agree without a comparison. It asks for the scope of the parameters, the declared type and the closed type, and gives the `Type` with which a variable, an expression, a result or a field is created. Nothing renames a type afterwards. What would break the rule is decided once for each declaration:

- A struct of a generic declaration implements `StoredValue` and is an element under `StoredItems`, also for arguments without an end. `Releases` is a constant made from the policies of its arguments, so a block of plain rows has no loop at its end.
- The placement behind a managed box, a loan cell, an interior word and the names of the storage operations hold for all applications if one of them needs them.
- Where the rule cannot hold, a field gets a parameter of its own, as above. A fixed array of a parameter type and an atomic word are such fields. A signature with such a type is a second body under the named limit "native form of a signature".

**Values of a parameter type.** They have three operations, and one function writes each: a transfer `Transfer.Take(ref value)`, a copy `KItems.Copy(value)` and an end `KItems.End(ref value)`. A body that only moves, lends, ends, copies or compares such values has the same text for every argument. A conversion, arithmetic, an order, a text built from the value, a type test or a branch on the type depends on the argument. Which parameter positions a body depends on is found once in shared for C# and Mojo, and a call carries the dependence of the callee to its caller.

**One policy for each type.** A closed type has one policy struct in the whole program. It is `PlainItems<T>` or `StoredItems<T>` if the type needs nothing else, otherwise a generated struct that implements `Items` and every work that the program asks of this type. So `Map<string, int>` and a `Row<string, int>` inside it name the same policy, and the rule above holds for policies too. `Items` compares as well: `KItems.Same(left, right)` is the comparison of the type, with the operator `==` for a floating-point number, because `Equals` treats two NaN values as equal.

**Open unions.** A union type with a parameter follows the record: `definitions.union` gives its pattern and arguments, and it has one generic struct. An arm of a parameter type has a named factory, because C# cannot convert implicitly if two arguments are the same type.

**One value or null.** `T | null` has the same form for every `T` that C# cannot make nullable itself: the runtime struct `Maybe<T>`. There is no generated struct for it, and a block of such values has the policy `MaybeItems<T, TItems>`. A number, a string and a handle keep `uint?` and `string?` in closed code. Only there a closed caller converts at the call: An end takes the value out with `Leave()` first. So it cannot end twice, also if its own end fails and the storage around it ends afterwards.

    uint? count = counts.Remove("a").Nullable();

A read loan of `T | null` is a read loan of `T` that can be absent. It is `ref readonly T` with a null reference for the absence, as in `CollectionsMarshal.GetValueRefOrNullRef`, and `Loan<T>` without a source if the loan is stored. So `Map.Get` returns the address of the value, copies nothing and allocates nothing, and an atomic word inside the value is the word itself:

    internal ref readonly V Get(in K key)                       ref readonly Row row = ref rows.Get(key);
    return ref Unsafe.NullRef<V>();                             if (!Absent.Is(in row)) { total += row.Count; }

Closed code reads a number, a string or a handle from such a result with `Absent.Read(in result)`, which gives `uint?` or `string?`. If the argument for `T` is itself a union or has a null of its own, the class keeps its form, and the closed caller removes the second level at the call, because source `null` is one state:

    Int32OrString old = table.Replace(1, 42).Item;      // Maybe<Int32OrString>: an absent one holds the union with tag zero

In the other direction, a union with tag zero becomes the absent `Maybe<T>` or the absent loan. `UnionLoan` is left for a loan of two or more alternatives that do not lie in one union.

**Order of the work.** Names and policies of every generic declaration, then the closed layouts, then the bodies. Policies are a fixpoint over the declarations: a parameter has one if a field stores the value in a block, if a written body ends, copies or compares a value of it, or if it is handed to a declaration that has one at that position. Every step reads the selected bodies and never the emitted text.

**An atomic value.** C# copies a struct before it calls a method on a read-only reference to it, unless the method is `readonly`. A copy of an atomic word is another word. So a place that holds an atomic value or an interior cell is passed and returned with `ref`. In a generic declaration one argument decides for the parameter: if any application has such a value for `T`, each input and result of type `T` in that declaration uses `ref`. The change is one of spelling only, since both forms pass an address:

    internal static ref T Deref<T, TItems>(in Arc<T, TItems> @this)       // Arc<Atomic<int32>> is in the program
    internal static ref readonly T Deref<T, TItems>(in Arc<T, TItems> @this)   // otherwise

### Records and containers in generic definitions under rule 62

A record type with a generic alias is a generic struct. The alias declares its parameters, and every closed record that applies the alias supplies the arguments:

    type Row<K, V> = { key: K; value: V };      internal struct Row<K, V>
                                                {
                                                    internal K _key;
                                                    internal V _value;
                                                }

Shared gives the alias and the arguments of a closed record. A record without an alias keeps the name of its fields. A `Block<T>` and an `UnsafeCell<T>` are native generic types, so the field `Block<Row<K, V>>` is written `Block<Row<K, V>>`. A nested application takes the parameters and policies of the enclosing declaration. An argument that is closed in the source stays closed.

Assignment replaces a value whose end has nothing to do. A value of a parameter type goes through the policy.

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

A shared body calls a function of an interface through the policy of the parameter, as it does for a chosen function ([below](#what-a-policy-adds-for-its-type)):

    interface Step { next(this: mut<this>, n: int32): int32; }
    function advance<R extends Step>(value: mut<R>, n: int32): int32 { return value.next(n); }

    internal interface NextItems<T> { static abstract int Next(ref T self, int n); }

    internal static int Advance<R, RItems>(ref R value, int n) where RItems : struct, Items<R>, NextItems<R>
    {
        return RItems.Next(ref value, n);
    }

    internal readonly struct ItemsFirst : Items<First>, NextItems<First>
    {
        public static int Next(ref First self, int n) => self.Next(n);
    }

This is the only form. A struct constraint such as `where R : struct, IStep` cannot serve a number, a text or a class of another assembly, so it would need a second form beside it. .NET compiles the body for each struct policy and calls the function directly. There is no interface object, no allocation and no dynamic lookup. `value` goes by `ref` if the function changes it and by `in` otherwise.

The member takes its inputs and its result from a function that answers. All types that answer have to agree on them. Only the own type can differ, where it stands alone: `merge(other: this)`. A body keeps its closed types if they do not agree, if the function has type parameters of its own, if it needs the executor, or if the type is a class with one shared object.

A C# signature has no failure mode. A selected failure keeps its local cleanup and handler. Where the written body has a continuation for an end that is total in one application, the same handler stands there and never runs.

### The end of a generic struct

A generic struct with anything to end in one of its applications has one method `End()`. It calls the cleanup of the author, then ends the fields in reverse order and clears the place:

    internal void End()
    {
        this.Close();
        Transfer.End<V, VItems>(ref this._value);
        this._rows.End();
        this = default;
    }

A field that a parameter writes ends through its policy, and a field with a struct of its own through the `End()` of that struct. An application without a duty has a policy whose end does nothing, so the same method costs nothing there. Each field ends also when an earlier one fails, and the first failure leaves at the end.

A declaration that contains itself, such as `class Tree<T> { value: T; kids: Tree<T>[]; }`, implements `PendingAction` itself. `End()` is `Work<Tree<T, TItems>>.Run(ref this)`, and its list goes to the stack of the pending ends as a `ListStep<Tree<T, TItems>, …>`. So the depth of a tree does not become the depth of the call stack. A cycle that only closes through an argument, such as a `Scope` in the `Map<string, Scope>` of a `Scope`, ends in nested calls. Its depth is the depth of the value.

The cleanup of the author can need a closed body, for example since it calls `allocator.release` or computes with a value of a parameter. Then there is one body for each application, and C# has no way to choose between them by the arguments alone. The struct gets one more type parameter for the end. It is an empty struct that forwards to the body of that application, so the call is direct and costs no field:

    internal struct AllocatedList<T, A, TEnd> where TEnd : struct, EndHook<AllocatedList<T, A, TEnd>>
    {
        internal void End() { TEnd.End(ref this); … }
    }
    internal readonly struct HookAllocatedListUint8Heap : EndHook<AllocatedList<byte, Heap<byte>, HookAllocatedListUint8Heap>>

A body that names such a type with parameters of its own is closed as well, as it is for every other extra parameter. A cleanup that has one body for all applications stays a method of the struct.

**An end that needs the executor.** A function value, a cleanup of the author or a policy can need the executor of the caller for its end ([part 5a](05a-executor-boundary.md#release)). Shared says so for each application. If one application of a class needs it, the one `End` of the class has it as an input with a default, so the other applications and their callers stay as they are:

    internal struct Waiting<T, TItems> : StoredValue<Waiting<T, TItems>> where TItems : struct, Items<T>
    {
        internal void End(Executor executor = null!)
        {
            Transfer.End<T, TItems>(ref _value, executor);
            _rows.End(Transfer.For<Row<T, TItems>, StoredItems<Row<T, TItems>>>(executor));
            this = default;
        }
    }

A policy gets its caller with `Transfer.For<T, Policy>(executor)`: it makes the policy value and, if `Policy.Called` is true, hands the caller over with `Enter`. `Called` is a constant of each policy, so .NET removes the call for every other one. `StoredItems`, `OwnedItems` and `MaybeItems` pass the caller on to the value inside. A generated policy keeps it with its own type and refuses an end without one. A body that ends such a value in another place than an `End` is closed, since its application has an input that the others do not have.

### Two physical forms of one function

C# has two forms for a loan. A `ref` is an address and costs nothing, but .NET allows no `ref` in an object. A loan that an object keeps is a `Loan<T>`. Most functions need one of the two. `Rc.deref` needs both: one caller reads the result at once, another one stores it in a cursor.

    internal static ref T Deref<T, TItems>(this in Rc<T, TItems> @this) where TItems : struct, Items<T>
    internal static Loan<T> DerefLoan<T, TItems>(this Loan<Rc<T, TItems>> self) where TItems : struct, Items<T>

Such a function has a body for each physical form that the program uses. `layout/generic/stored.ts` finds the form of a body:

- It starts from two facts of shared for the result and for each declared binding: the loan is stored, or the loan goes to an interface.
- A caller names the form that it calls. So the forms of the called bodies belong to the form of the caller. Repeat this until no body changes. A call through a policy is left out, because the policy names the function.
- A type argument is never an input. Two applications with the same facts share one body.

The plain form keeps the name of the source. The name of the other one ends in `Loan`. A third form of a caller has the number 2 after it. The two names differ everywhere, because C# prefers a member of a struct to an extension method of the same name.

A cleanup hook has one caller, the `End` of its struct. If the hook has two physical forms, the class gets the parameter `TEnd`, as in "The end of a generic struct".

Each additional body counts under reason 5 of rule 62 with the name "stored reference". Without this split one stored use would turn every `Deref` into a `Loan<T>`, and a cleanup would need its receiver in a managed cell. Shared has no such split: Rust and Mojo write both uses with one lifetime parameter.

### Lists and native operations in generic definitions

**Lists.** A list is always `ListBlock<T, TItems>`, and its policy as an element or as an argument is the runtime struct `StoredItems<ListBlock<T, TItems>>`. A list in a local or in a field ends with `list.End()`. There is no generated policy for a list type, because such a struct could name only the closed type. A list inside a recursive group of types is the exception. Its end goes through the step that releases the group without recursion.

**Native operations.** An operation of a native class whose C# declaration is the same for all arguments has one key. `layout/generic/operation.ts` gives these operations to the shared definitions. Otherwise shared treats `Allocation<int, Header>.Count` and `Allocation<string, Header>.Count` as two different steps, and every method that calls one of them is written again for each argument.

### No protection without need

A `try` statement with a `finally` is written only if both parts hold a statement. `Frame.protect` decides this after both are written. With an empty `finally` the statements of the block become part of the surrounding block. With an empty block only the ends are left, and they follow without a `try`.

### A generic class with one shared object

The handle of such an object is the `Owner` of every other shared object, and its struct holds the fields. A policy for the handle cannot be a `StoredItems`, since the handle does not know its struct. The struct ends the object through the handle, and `OwnedItems<Node<T, TItems>>` is the policy of a place that holds one:

    internal struct Node<T, TItems> : OwnedValue, PendingAction where TItems : struct, Items<T>
    {
        internal Maybe<Owner> _next;
        internal T _value;
        static void OwnedValue.Release(ref Owner value) => Work<Node<T, TItems>>.Run(ref value);
    }

A chain of such objects ends in steps, as a list of a recursive struct does. A field with the class itself goes to the stack of the pending ends with the struct as its action.

### One call for a native class with parameters

A native class that keeps the values of its parameters, such as `Allocation<H, T>`, has one bridge for each operation. The bridge has the parameters of the class:

    internal static ref T N5<H, T>(Allocation<H, T> a0)
    {
        return ref a0.value();
    }

So a body with parameters can call it, for example `N5(in this._claim._address)` in `Ticket<T>`. C# infers the parameters. The values cross as they lie in their slots, without a conversion. A bridge that converts a closed type, such as a text or a range, keeps one form for each application.

### What a policy adds for its type

A shared body cannot write `==` between two values of a parameter, and it cannot name a function that has one body for each type. Both become static members of the policy of that parameter:

    internal interface HashItems<T> { static abstract uint Hash(in T key); }

    internal struct KeyIndex<K, KItems> where KItems : struct, Items<K>, EqualItems<K>, HashItems<K>
    {
        internal uint HashOf(in K key) => KItems.Hash(key);
    }

`EqualItems<T>` has `Same` and is part of the runtime. Each function that shared calls `chosen` has one interface of its own with one member. The name of a member is unique in the program, so two functions with the same signature stay two members. A parameter has an interface if a written body uses its member, or if it goes to a parameter that has it.

A closed type at such a parameter has one policy in the whole program, `CompilerServices.ItemsUint32`. It implements every interface asked of this type, and each member calls the function that the program selected for it. Every other container of the type names the same policy, so `List<uint>` stays one type. Copy and end come from the policy that the type has without these members.

A body stays closed if it compares a parameter by order, computes with it, or passes a type that contains a parameter where a member is asked.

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

### Physical dependencies and loading cycles

Complete the walk over the stored fields before selecting declarations that only type arguments mention. Traverse every emitted argument transitively, even when its layout has no other use.

.NET refuses two structs that reach each other through the arguments of generic structs, also if nothing is stored inline:

    struct Node { Arena<Edge> edges; }
    struct Edge { Arena<Node> nodes; }          TypeLoadException

It accepts a struct that only reaches itself this way, such as `struct Node { Arena<Node> children; }`.

Often no value of the argument is stored at all. `Key<Row>` only says which table an index belongs to:

    class Key<Row> { index: uint32; }
    class Edge { next: Key<Row>; }          struct Edge { Key next; }
    class Row { edge: Edge; }               struct Row { Edge edge; }

If an argument for such a parameter closes a cycle in the program, the struct does not have the parameter: `struct Key { uint index; }`. The source has checked already that no index goes to another table. `layout/generic/loading.ts` decides this once for the declaration, before any form. A field of another declaration that passes the parameter on loses it as well. A body that uses the parameter in any other place, such as `make<Row>(): Row[]`, has one body for each application. All other parameters stay, also unused ones.

A cycle through a stored argument remains. Find the cycles through two or more declarations once, in the order of the program, and cut each at its first field whose class is generic and whose storage needs no parameter that lies on the cycle.

A class that is cut anywhere keeps its fields in one storage struct and nothing beside it. The storage struct has the references to values of a parameter type as `object`, and only the parameters that a field stores inline. A cycle that only consists of values stored inline would be a struct that contains itself, and the language refuses it. So every cycle has a field that can be cut. In `Node → Arena<Edge> → Edge → Maybe<Arena<Node>>` the last field stores its arena inline and stays as it is, and `Arena<Edge>` is cut.

    internal struct ArenaStorage { internal object _block; internal uint _count; }

    internal struct Arena<T, TItems> where TItems : struct, Items<T>
    {
        private ArenaStorage _storage;
        private ListBlock<T, TItems> Block => Unsafe.As<ListBlock<T, TItems>>(_storage._block);
    }

    internal struct Node
    {
        private ArenaStorage _edges;
        [UnscopedRef]
        internal ref Arena<Edge, PlainItems<Edge>> Edges => ref Unsafe.As<ArenaStorage, Arena<Edge, PlainItems<Edge>>>(ref _edges);
    }

Two facts carry this, and neither compares two layouts. A struct whose only field is another struct has that struct at offset zero, with the same size, alignment and reference map. And `_block` only ever receives a block of exactly this type, because the constructor and the methods of `Arena` are its only writers. The returned reference lives as long as the reference to the node, which `UnscopedRef` states to the compiler. A test for each cut class compares size and alignment, and runs a collection between a write through one form and a read through the other.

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

### Local transfers of a parameter type under rule 62

Carry the declared open type of a local into its temporary on a pending return. A transfer from a place of a parameter type takes and clears the home with the local transfer helper. A constructed type retains its own operation.
