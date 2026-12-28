# 6. Libraries

[Forms in C#](../lowering.md) selects the representation.

The reader reads metadata bytes before checking, without loading assemblies. The emitter takes checked external ids and native links.
Use part 0 for meaning and part 24 for selection, Supply, demand, projections and sites.
Apply reader policies only before checking. [Our packages](https://github.com/tsoniclang/tsonic-csharp/blob/ceb9e2594b5fdc7941916e919cee83bf6cc019dd/docs/libraries.md) use this interface.

## 1. Files
Part 1 owns the file inventory including `libraries/packages/` for
assembly identity, images and tables. These modules depend only on
the shared public reader interface and platform services.
Package suppliers stay in their packages as in part 10.

## 2. Finding
1. Locate the selected .NET 11 SDK and the matching `net11.0` reference
   pack. The tested baseline for the trials is SDK 11.0.100. Bind to one
   validated SDK/pack combination for a release. Query MSBuild once for
   TargetFramework, NETCoreSdkVersion, NetCoreTargetingPackRoot and
   KnownFrameworkReference. Only assembly imports and provider references
   require the selected project's
   restored `obj/project.assets.json`, with package folders, target graph,
   compile and runtime assets, framework references and project identity.
   A custom project must supply the same resolved inputs. Do not interpret
   conditions in MSBuild source. Report missing assets with the restore command.
2. The shared npm reader resolves the direct Tsonic dependencies of
   each requesting package from package.json and node_modules. Keep its
   package-instance identity through reach, even when two copies have the
   same import name. Read tsonic.json at the package root. Select that
   package’s own .csproj for native work. Generated calls compile in the application. Resolve their CLR imports
   in its restored graph and name the requesting package on failure. Never infer Tsonic imports from NuGet names or assets.
   The shared command resolves relative names, library names, ambient names
   and visibility. For example an absent `node:fs` gives LINK07. A bare
   namespace is passed to the platform after shared lookup.
   The provider project owns native dependencies and their versions. Packages ship c-ares and nghttp2 (ABI 14, version 1.69 or later) for linux-x64 and osx-arm64. Only globals-csharp ships libcrypto 3 for osx-arm64. Node-csharp depends on globals-csharp and uses the same file. Store shared libraries under `runtimes/<rid>/native` and include their licences. Build from pinned releases with checked SHA-256 values. The package check verifies the files and versions. Load bundled libraries on first use only from beside the program. Report the requested operation and missing library directly. Linux uses the system libcrypto.so.3. Updating bundled OpenSSL for a security release requires releasing only globals-csharp again.

## 3. Reading
3. A .NET namespace is one described module across assemblies. For
   `import { File } from "System.IO"` follow the public type and forwards to
   the definition. Keep the facade for reference and the actual identity
   for equality. Multiple definitions of a full name give an omission with
   both origins. No namespace gives the missing-module reply. No preference
   by file order. Follow a forward once per identity, detecting cycles.
4. Read PE sections and CLI metadata tables with bounds on lengths, offsets,
   nesting and references. Index public names first. Read requested members,
   constructors, bases, bounds, signatures and their referenced types to
   closure. Charge bytes and work to the C# reader's limits. Never run a
   type initializer, attribute constructor, analyzer or generator.
5. Intern a type by assembly identity, namespace, containing types, metadata
   name and arity. Add member kind, static/instance, name, generic arity,
   calling convention, parameter modifiers, types and result for a member.
   Preserve separate synthetic overloads for defaults and calling forms.
   Use those keys for described declarations and links. A module's content
   includes the content of each contributing assembly and reference pack.
   Keys and ordering cannot depend on absolute package locations.

### Physical reader boundary

The bootstrap reads files, hashes their bytes and decodes restored JSON
through the host. Only the reader in Tsonic interprets PE, metadata,
attributes and signatures. It accepts bounded file images, maps RVAs
only within backed section data and refuses an invalid index or
unsupported table layout. Compressed metadata uses ECMA-335 partition II
table numbers and heap flags. Parsing runs no SDK, reflection or assembly
resolution hook. Report the path of a bad image. Omit an unrepresentable
member independently. See part 7 for trust in project evaluation.

Describe the requested declaration inventory before emission. At emission
use only selected link uses. Follow a closed source component by the
supplied type path. For `xs:string[]` an adapter can require `string[]`.
Keep CLR signature substitution and assembly identity in the provider.
The [reader](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#2-the-interface)
limits the graph for the whole project to 512 MiB of assembly images
and 16,777,216 index and member work units. Coalesce all uses of one namespace before publication,
describe a referenced type only once by assembly identity and use
`refer` for its type-only imports. Keep provider paths for build inputs.

An assembly lookup indexes source spellings separately from metadata
names. Keep the declaring type on inherited links. Visit nearer types
first and suppress hidden signatures before comparing overloads. Resolve
each dependency by full name across the selected images. A handle
reference contributes its type head even when no members were requested.
Array links use a single ClrArray<T> identity in the answer. The command
maps that identity to the same canonical declaration across modules.

## 4. Names
Read package and project identities from restored assets. For a referenced
native npm provider compare its resolved project path with the installed
instance. If missing, name the exact `dotnet add reference` command and
restore. Match external metadata by full identity. Preserve distinct
compile and runtime assets and report conflicts with both origins.
The user builds provider projects via project references. Neither their
implementation assemblies nor a local assembly are inputs for binding
Tsonic source declarations. The SDK owns C# compilation and diagnostics.
Use distinct qualified supplier names. A project reference alone cannot disambiguate two equal global names.

Index public names across the restored set by namespace and case-sensitive stem. Use `Outer_Inner` for nesting.
One index names requests, declarations, references, receivers and signatures. Keep the original CLR name on the link.
With Box and Box<T>, expose Box and Box_1<T>. A lone Box<T> has no suffix. With only generic alternatives suffix each.
If the projected name already exists, refuse the collision. Never silently choose a different declaration.
Describe each answer with the declaration, facts and reason for each omitted item or input. Test both Box arities together.

## 5. Forms
| Native form | Description and conversion |
| --- | --- |
| Signed and unsigned 8, 16, 32 and 64 bits, `Half`, `float`, `double`, `bool` | Exact language width and kind. `char` is a `uint16` unit, `nint` and `nuint` use 64 bits on both hosts. A bfloat16 payload needs the explicitly agreed native representation. |
| `string` | Tsonic `string`. Convert once at the boundary, validate incoming units. No loan points into a converted string. |
| `object` | `Unknown`. Box only here when necessary. Keep the distinction between absence in the box and an absent box. |
| Nullable value or nullable reference | Union with `null`. Without evidence allow null on output and require a present input. Preserve nullable context, attributes and nesting. Omit a form that collapses two states. |
| Class or opaque reference | Handle with identity. Preserve reference identity and base conversions. A field-only options type with independent values can use category value when proven. An optional field absent at the call is omitted. |
| Struct with hidden state, including decimal and wide native integers | Value in a managed cell. Keep value-copy semantics even if fields include references. A changing receiver is `mut`. An enum is a value with constants, exact width and `with` and `has` for flags. |
| Interface | Include required members. Default implementations stay on the concrete class. Use a handle if any requirement cannot be described. Use `InterfaceLayout.requirements` and `Delivery.methods` by id for a program implementation that can cross safely. |
| Tuple | Use metadata names or `first`, `second` and successors. Keep nested elements in field order. |
| `in`, `ref readonly`, `ref` | Loan for reading or change as appropriate. Pass the actual place for change. A read-only result of number or text is copied. Other loan results require provable origins and a stable representation. |
| `out` | No input. A single out with no return becomes the result. Otherwise make the record of named outputs and `returned` if present, on normal completion only. Omit a name collision or a field the record cannot own. |
| `ReadOnlySpan<T>`, `Span<T>` | Read or mutable slice for binary-compatible elements. Borrow the exact storage for the synchronous scope. For a writable span state `contents` on both exits under shared part 14 §4. A writable `ref int` permits `replace`. For a returned slice require a named, stable source, valid bounds and no stronger lifetime. |
| CLR arrays | Identity-preserving native handle with indexed methods and explicit conversion to a list. A declared by-value copy maps to a fresh array of converted elements only where the signature and effects permit that copy. |
| `Task`, `Task<T>`, `ValueTask`, `ValueTask<T>` | `Task<void>` or `Task<T>`. Only owned task inputs. Observe a value task once. The declaration’s fails flag covers creation only. Translate a declared fault at delivery even when creation cannot fail. See [part 5](05-tasks-and-threads.md). |
| Enumerator | A `GetEnumerator` method giving `Sequence<T>` with make, advance and close links. A count and value indexer alone do not give `Indexed<T>`. |
| Delegate, event | A function type when invocation, thread and lifetime are known. Expose subscription as a method returning a removable handle when deterministic release is guaranteed. |

Keep overloads for omitted trailing defaults. For a `params` array,
provide individual overloads for zero through eight trailing arguments
as an initial reader policy, and a list form for any count. Test the
boundary and overload collisions before fixing that expansion limit. Include inherited members and `asBase()`. Map properties
to read and write overloads, indexers to `get` and `set`, extensions to
functions with receiver first, operators to supported operators or named
methods. A constant without a known value or a changing static property is
a read method. Use closed substitutions and enforce every native constraint. Never equate CLR types by projected spelling.
For a type parameter result name possible origins per shared part 14 and set escapes to result for exactly those slots.
For example, Single<T>.Echo(n: T) gives origins<T, this | n>. Its getter gives T from this alone.

**Native arrays.** Use the declared retention of each input. Borrow stable, compatible live ranges only for synchronous nonretaining span calls. Part 2 covers stored slices.
Keep identity for mutation, retention and alias observations regardless of spare capacity. Require permission to copy or consume. Follow checked failure actions for partial imports and held claims.

| Selected boundary | Tsonic | C# and observable result |
|---|---|---|
| ReadOnlySpan<int> | `read(xs.slice(i,j))` | `Host.Read(s.ReadOnlySpan())` borrows the exact slice without copying. |
| Span<int> | `edit(xs.slice(i,j))` | `Host.Edit(s.Span())` borrows writable storage. The caller sees changes. |
| int[] by value | `send(xs)` | `Host.Send(Arrays.Export(xs))` copies only live elements where all required observations agree. |
| int[] by transfer | `take(move(xs))` | Transfer a detached exact-length array only where identity and the contract permit it. Otherwise copy the live prefix and consume the input once. |
| int[] with visible writes | `const h=xs.toArray(); Array.Reverse(h); h.get(0)` | `toArray()` copies the live elements once. `System.Array.Reverse((int[])h.Value!);` reverses that same array. For [1,2] h now starts with 2. Reversing another copy would leave 1. |
| int[] result | `const h=fetch(); use(h); h.toList()` | `var h=Managed.Wrap(Host.Fetch()); Host.Use((int[])h.Value!);` preserves the retained array. Only `toList()` copies it back. |

### Adapter selection

Keep the token and selected passing on the link, including in, hidden out positions and params count or list.
Check the closed native signature in its original order. An in input matches &T and passes the exact T by in.
Use its argument cell directly or name the converted value once. Source ownership is unchanged.
For Sum(params int[] xs), compare Sum(), Sum(2,3) and Sum(list) against one int[] slot.
Check each expanded element and construct one typed array, even for zero. Export a list once to a fresh array.
Pass a ClrArray handle unchanged. Test zero, two, eight, list, collision and in alongside hidden out.
Preserve generic arity and constraints. Omit a bound without a closed proof. Represent fields and enum
constants by zero-input methods. A writable struct receiver requires exclusive access. Require the native
project path from project settings before registering a supplier.

### Library attributes

The metadata reader resolves an imported marker by the full name of its
attribute class. Require a public concrete System.Attribute descendant,
an applicable AttributeUsage and supported constructors. Publish one
function declaration per constructor with the same source name and its
own typed parameter list. The shared checker selects the overload by
the number and kinds of the constants. Read
writable public instance fields and properties. Record the selected
constructor, typed positional and named arguments, destinations and
multiplicity. Classify compiler-sensitive attributes separately. A
marker never supplies proof about the program or its representation.
The target uses Attribute.marker and its library binding to retrieve
the native identity and emits no runtime call.

## 6. Facts
Substantiate synchronous use, nonretention, nonreplacement, infallibility and thread independence. Omit missing lifetime facts.
Apply shared part 14 to every member. Read System.Runtime.CompilerServices.MemorySafetyRulesAttribute on the module.
Version 2 supplies memory safety unless System.Diagnostics.CodeAnalysis.RequiresUnsafeAttribute marks the method or field.
Without version 2 only the pinned framework supplies that evidence, excluding the same marker, byrefs, Span, ReadOnlySpan,
pointers, IntPtr and UIntPtr anywhere in the signature, including omitted arguments, results and nested types.
Exclude these unchecked owners from that fallback too. System.Runtime.CompilerServices.Unsafe, System.Reflection.Pointer,
System.Runtime.InteropServices.{Marshal,MemoryMarshal,NativeMemory,CollectionsMarshal,ImmutableCollectionsMarshal}.
Otherwise state the operation, version and responsibility for retained and returned objects in requires. Check MoveNext, get_Current
and Dispose individually. Omit an implicit protocol if any step lacks evidence. Test ref and span without version 2 and a marked step.

At output use ExternalRules and each ParameterRule directly. Bind id and closed application.
Keep described as provenance. Never guess a contract from the CLR member.
At an unsupported use report its reason and site. An explicit condition
remains a provider precondition. No second test of source permissions.

| Rule | C# adapter |
| --- | --- |
| mayFail, executionMayFail, closeMayFail | Separate entry, delivery and disposal boundaries. Use the corresponding action or operation route. |
| returns, independent, device | Preserve terminal calls. Respect thread requirements. Use part 5 for dispatcher demand and part 9 for device uses. |
| receiver, inputs, places | Omit a missing receiver. Apply each parameter and numbered callback rule at its own position. |
| WriteEffect for normalWrite, failureWrite | Select the actual exit. None leaves storage intact. Contents preserves the original owner. Replace permits a new value at the original address. |
| retained, plain | Retain converted inputs for the promised lifetime. Use only the permitted plain ABI. Never extend a loan. |
| Condition | Absent needs no condition. AboveMinimum and Residual carry checked preconditions. Neither grants a pointer, an omitted check or a callback right. |
| allowedValues with AllowedValue | Preserve absent versus a supplied list. Pass Text, Number as decimal text and Truth as boolean to native binding without a new source conversion. |
| CallRule | Use stated, later and overlapping for callback lifetime and synchronization. An unstated rule gives no extra guarantee. Locate refusal at that use. Kernel work goes to part 9. |

Bind the closed call to mayFail. Bind native task exception conversion to executionMayFail. Require this edge
for UTF-16 validation and fixed-length checks at delivery. Detach alone is infallible. A task returning an owner
needs closeMayFail for Dispose. Send that error to the closer, or to Uncaught after detachment.
Report a missing edge with CSHARP_LINK at the use. For example, readAsync(): Task<string> needs failslater even with fails false.

Keep state hidden on its program thread and loop. For `on(cb)` keep
`loop.Add(cb)` until detach. Capture SynchronizationContext.Current there.
The context implements IServiceProvider. GetService(typeof(CancellationToken))
returns the loop end token. Register a synchronous, idempotent detach and
close action for shared connections, timers and retained callbacks. Dispose
the registration on early close. Cancellation runs on the program thread.
Only explicitly owned host work uses OperationStarted balanced once with
OperationCompleted. A timer, listener or observer posts without acquiring
ownership of the program. The dispatcher delivers reports queued when
the entry ends and cancels remaining registrations at shutdown. Post is asynchronous. A late post loses its managed
references without invoking the callback. Keep each native owner covered
by cancellation until delivery takes it. A foreign framework state object
does not transfer disposal rights merely by being passed to Post.

For a generated callback transferred for retention, the provider removes
the delegate first, then calls IDisposable.Dispose on its target exactly
once on the program thread. Only a target supplied under this ownership
contract grants disposal rights. No Tsonic runtime type crosses this ABI.

An immediate delegate borrows the environment during the call. A retained
callback needs a real terminal event. Its managed owner holds the environment,
active count and detached flag. On detach deny new invocations. End once on
the program thread when the last active invocation exits, including error,
registration failure, cancellation, source disposal and loop shutdown.
Unregister before invoking user cleanup. Apply the declared failure rule to
that cleanup. An adapter for a retained callback must have evidence for the
end operation. An arbitrary delegate handed to an opaque library lacks it.
No finalizer runs Tsonic code.

A managed interior byref is valid directly inside its synchronous call. A
reference into a moving object cannot become a stored native pointer.
A returned loan needs a stable backing from an eligible input. Recover the
offset within that backing while it is live, validate type, range and
alignment, including a legal empty slice. Exclude links whose native
result can outlive or detach from the backing. A temporary converted value
never stands for a writable place. For a writable native handle field use
the managed cell that actually holds that field, keeping the cell rooted
through the call and on an exceptional return.

## 7. Links and calls
**Selection.** Keep the native signature for each exposed form and the
evidence that an explicitly typed C# call selects it. Use the SDK compiler
as the authority in the provider comparison tests. The reader resolves
exact supported forms from metadata after the one MSBuild evaluation.
If the proof requires dynamic binding or an unavailable fact, omit the
form with a reason. Keep the generic argument, optional field and receiver
conditions. Distinguish static option values that give different results
by distinct fixed input types. A `values` restriction cannot disappear
through an interface or a function value. A count and an indexer returning
a genuine loan can supply `Indexed` with a proved lifetime.

### Assembly call selection

Keep the instance flag, passing, access and signature. Map class declaration IDs to qualified
CLR names. Input zero supplies the receiver on an instance call. It does
not count as a parameter in the metadata signature. Substitute whole
method parameter tokens in that signature with the actual CLR names
and compare convention, arity, input list and result before emission.
Constructors return void in metadata and deliver an object to the caller.
Use an ordinary managed reference for reference identity, including ClrArray,
and project the exact CLR type at each use. Keep an outer nullable tag
separate. Close T parameters from the declaring type separately from M parameters
of the selected method. For `let b=copy(a); b.inc()` copy the struct to
b's distinct cell. Pass its actual field by ref on success and failure.
Respect both write effects. For an omitted suffix compare the selected prefix
and let the C# call use the declared defaults. Keep the complete signature
and omitted count in the supplier identity.

Every native fixed result uses part 10, Fixed arrays in source providers,
including nongeneric declarations. The public array conversion of part 1
is a separate CLR client boundary. A synchronous never-returning
provider uses a void CLR signature. Its no-return guarantee is part of
the supplier contract.

The reader's output names and conversion positions restore hidden byrefs
in declaration order. Match each with its record field by name, then
supply a typed output local in its original argument position. A direct
return occupies the field named returned. Only a successful invocation
starts conversion. If a later import fails, close the partial record.
Transfer the full record before its cleanup on success.

A public entry accepts nullable scalars and text, and by-value arrays
of plain scalars or strings. Retain the outer optional tag through the
last conversion. For a task reading a public input, put the converted
value in a managed cell before lending it. The wrapper awaits the
published task, then performs visible ends in reverse input order. Closing a publication closes its producer before cancellation
is delivered. No pointer into a managed async frame crosses a wait.

The command assigns assembly descriptions the package instance defined
by assemblyInstance. Select Managed for a handle declared in that instance.
File declarations also have external IDs. They retain their provider's
typed representation. Any raw pointer use belongs to the package of part 10.

## 8. Native files
A local operation needs three files. The declaration is `src/text/render.ts`.

    export declare function width(value: string): uint32;

`src/text/render.rules.json`

    {
      "width": {
        "thread": "any", "requires": "nothing", "fails": false,
        "inputs": [{ "keeps": false, "escapes": "no" }]
      }
    }

`src/text/render.cs`

    public static class text_render
    {
        public static uint width(string value) => (uint)value.Length;
    }

Here `width` counts UTF-16 units in a non-null string. A borrowed input
needs `"escapes": "no"` or a result origin.

Compile the file with the generated sources in the [user project](07-command.md).
Use the native project settings for the physical path. The rules file shares the native
file's stem. A target-specific module `render.csharp.ts` has the same logical
id as `render.ts`.

* Native program files use the global namespace. Each native library file
  declares one file-scoped namespace for its npm package. This applies to
  the root library project and installed packages alike. Remove the initial
  `@`, split on `/`, replace characters outside the C# identifier alphabet
  with `_`, prefix a leading digit with `_` and escape keywords with `@`.
  Join segments with dots. For example, `@tsonic/node-csharp` declares
  `namespace tsonic.node_csharp;`. Report CSHARP_LINK with the required
  namespace for a missing or mismatched declaration. Refer to package
  suppliers by their full name, such as `global::tsonic.node_csharp.timers`.
  If different linked npm names produce one namespace, report CSHARP_LINK
  with both names. Generated public exports retain the encoded namespace
  from part 01. These readable names apply only to native suppliers.
  A copy in another package defines distinct CLR types.
* Use one C# identifier alphabet for suppliers, package parts and metadata. In preparation
  check the compact character ranges in layout/platform.ts against the pinned SDK's SyntaxFacts.
  Derive a class from the module path without its extension. Replace non-parts by `_`,
  prefix `_` for a continuation at the start, escape keywords with `@`. Keep `café` distinct from `caf_`.
  Thus `a.cs` and `a/b.cs` supply `a` and `a_b`. Reject collisions within an
  assembly, including `a_b.cs` beside `a/b.cs`. Different package namespaces may reuse the same class name.
* Functions are public static methods of the same name. A declared class
  is a public nested type with its declared name. Bind its constructors,
  methods, static members and fields on that type. Type parameters correspond
  by position. Compare actual substitutions and constraints for every use.
  Before writing, check visible fields of reached named native types with
  the SDK Roslyn reader. Bind closed field types and require a public instance
  member. Report CSHARP_LINK at the declared field for absence or mismatch.
  Use `Field.restricted` to skip private containment slots, independently
  of `readonly`. Positional tuple products need no named type. The prepared SDK inspector never builds or runs supplier code.
  A declared owner with platform release supplies an immediate `Dispose()`.
  For a consuming owner argument, save the managed object in a local.
  Convert all arguments in order before detaching any owned handles.
  A conversion failure leaves cleanup with the adapter. Once detached,
  the native callee owns disposal on success and failure. An absent
  optional value has no handle. Borrowed arguments never detach.
  Keep private state in static fields. Loading cannot have observable effects.
* Generate a direct qualified call from the declaration with the closed
  argument and return types, passing conventions and callback conversions.
  Emit a source line for the Tsonic use. The SDK checks C# accessibility,
  overload resolution and conversion when the user compiles. A missing
  file, colliding suppliers or unsupported declaration gives CSHARP_LINK.
  The native author remains responsible for declared behavior and facts.
  Use `Class.member(types)` or `Class.constructor(types)` in the rules file
  for overloads. The shared command reads facts once per file. Attributes
  on a package cannot silently override the file.
* For a shape that cannot cross directly, keep the public API in Tsonic
  and declare a narrower native operation in a private module. For instance
  pass primitive fields and construct the program's class in Tsonic. A
  callback is an argument. The C# file never names a generated type.

## 9. Left out
A selected .NET overload must be expressible unambiguously by explicit type
arguments, argument types, access and receiver. Emit that exact call. If
metadata cannot distinguish alternatives with the same translated form,
omit the conflicting forms and give both native signatures. Also omit
subclass-dependent, dynamic, pointer, unsupported byref-like, late reflection,
dynamic-code and trimming-dependent calls without a sound static form.
An operation that could only be acknowledged at an implicit step stays
omitted. A missing class constructor carries its own reason. No reflection dispatch
or generated dynamic code in the executable.

## 10. Unknown
* Keep the tagged value of part 2. For `Unknown.from(3).asNumber<float64>()`
  apply part 0, Results directly to the stored bits and requested domain.
  Convert text to a CLR string only at an actual object or string boundary.
  Import a CLR object once according to its native kind. Keep foreign
  references rooted. No reflection or parsing for language projections.

## 11. Functions of the interface
The command translates results into the shared replies for missing modules,
described modules, items, referenced types, facts and omitted names. Link
rows keep the declaration id, declaring assembly, declaring type, native
member, signature and conversion of each input, result and hidden output,
with lifetime and disposal evidence. Part 5 §5 uses the source binding and
its checked thread rule even for a synchronous post. No emitter nodes.

* An exported method is a public static C# method in the generated library,
  identified by module and name in the manifest. Inputs are checked for null,
  valid text, ownership and bounds before entry. Borrow spans under
  part 3 §3. Reject loans without a verifiable CLR lifetime, private
  generated types, unknown ownership of retained callbacks, unsupported
  open signatures and exports that cannot maintain thread affinity.
  A waiting entry returns Task or Task<T> under part 5. Transfer its
  result only on final success. A program error crosses
  as an exception with the whole message under part 3.

### Export identity and internal roots

Part 1 owns public identity and `selection.names`. For the CLR spelling
use a legal ASCII name unless it starts with `Encoded_`. Otherwise append
each decimal scalar with an underscore to `Encoded`. Never normalize.

An internal compile check selects roots for reachability alone. It emits
the same internal bodies and runtime dependencies without a public wrapper.
The command and the callable runner select exports and require a supported
public signature for each selected name. Private dependencies never need
a public signature.

For an exported identity use a ConditionalWeakTable keyed by the actual
managed object. Receiving the same live object returns its existing
wrapper. A lease protects the typed value in the handle under a gate.
Occupancy is independent of a default value. Allow shared readers or a
single writer. Transfer only an exclusively held value. Vacate the cell
before cleanup and discharge a lease at most once, including on failure.

Use ref only through a synchronous final use including cleanup.
For a longer alias take a managed holder under part 3 §3 or report
CSHARP_EXPORT at the input if the public form forbids it. A declared
conversion writes back on both exits after successful import.
Index<N> uses
uint with an exclusive upper bound checked before entry. A bfloat16
uses Single with rounding on import. A list of never accepts only an
empty byte array. Report CSHARP_EXPORT with the module, function and
input position or result for a shape without a public representation.

A record or ordinary data class projects to a struct with properties.
Encode non-ASCII or conflicting names by code point like entry names.
Copy scalar read fields and returned text before releasing their origins.
A projected record with a borrowed field is output only. Copy nested
collections into jagged arrays. Release partial imports on failure.
Use object and exact arm tests for distinct CLR types. Reject recursive
copies, nested identity, custom record cleanup, separate storage and ambiguous arms.
Use Action or Func when it fits. Otherwise declare a delegate for the
same admitted signature. Keep any required provider type. An immediate
input borrows it. A consuming single-method interface ends it after
invocation or unused release. Both use the dispatch proof in part 4.
A missing local construction alone does not exclude an outside delivery.

On the installed context IServiceProvider exposes the delegate
`Action<Action,Action,Func<Exception,bool>,Func<Exception,bool>>`.
Register the four functions in the order in LLD 05. Returning true
claims the failure. Read Environment.ExitCode for the current status.
Obtain `Action<int>` for immediate exit. Both operations belong to the
program thread and the registration ends with that loop.

An embedding API may register a validated source owner for a module.
Select by the program's external ID. The command qualifies source
owners globally. A test provider in the generated namespace has a
relative owner. In either case apply the same supplier uniqueness,
reachability and native adapter rules.

Func<long> reports cumulative idle nanoseconds of this dispatcher.
Accumulate monotonic ticks around Monitor.Wait alone and convert the
total using the clock frequency. Queue processing and handler execution
do not count as idle.

For the used applications in part 1 use part 24 `Supply` once. Report
`repeated` or absent `at` as CSHARP_LINK at the first provider use. Name
the external id and ask for removal of duplicate suppliers or addition
of a matching one. Use one link per id for all substitutions. A file handle without arguments
uses a managed root. A noncopyable platform owner can have private
representation fields. They describe containment. Its IDisposable provider
owns the actual layout. Dispose has no entry to a generated item policy.
For each selected Type of a generic platform owner check the closed owned
fields with Selection.hasDuty. If any has a duty, give CSHARP_LINK at that
type demand before emission. Do not infer the absence of a hook from the
size or storage of an item. A loan field transfers no end. For Deque<T>
with private items: T[], accept the integer case and refuse a class with
a drop hook or a sequence with a failing close. Test three numbered items
with one popped, an unfilled owner of the same type, and the sequence.
Reject the unsupported link even if the only operation is construction.
A borrowed text slice crosses as an independent array of strings.

For supported synchronous file callbacks, generate a delegate target
whose method enters the same dispatch table as a source invocation.
Check the calling thread. An immediate target borrows the environment
and detaches as the adapter exits. A delayed target takes the owned
environment. Its provider detaches it through IDisposable. Release the
environment only after the final active invocation returns. No assembly
callback gains permission from a file provider's contract.

A source registered by supplySerialSource promises to invoke callbacks
serially on the program thread, even where the source rules permit
overlap. An ordinary supplier cannot rely on that promise. An owned
returned delegate has a managed root and a typed invocation arm.
Returning an owned callback target transfers its original binding once.
Reject transfer of a borrowed, detached or executing target. A one-field
callback product without a user release hook uses ValueTuple of that
delegate. A borrowed single-method interface uses its closed delivery
and the same thread and lifetime checks as a borrowed function.
A native value result or ordinary read or owned input with two through
seven fields uses a tuple in field order. Apply the same mapping recursively
at every nested value and the ordinary conversion at each leaf. Populate
the protected result directly so partial imports unwind in reverse order.
A nested disposable owner needs a transfer contract before export.
Mutable receivers retain the named, writable field contract below.

## 12. Tests
### Selection and callback evidence

Before publication compare overloads at the same generic arity and translated input types.
Prefer an exact declaration, then omitted defaults, then params expansions.
Within each rank a direct signature precedes a signature with hidden
out parameters. The latter owes its inputs and result to the projection,
so it cannot displace an operation that already has those inputs.
For example, Math.DivRem on two int32 values gives the direct tuple.
Two direct forms that tie remain unavailable (LINK10). Keep both native
signatures in the reason. Send only the exact input type to the omission
alias under shared part 14. For BitConverter.TryWriteBytes use `Slice<uint8>`
there and keep `mut<Slice<uint8>>` on the supplied overloads.
For a direct Action, Func, Predicate or compatible
delegate, expose an owned function and assume retention, reentry, later,
foreign, repeated and overlapping invocation unless a narrower contract
is established. Accept native handling of failures. Keep unsupported
nested or by-reference delegate forms unavailable. A mutable struct method
uses an explicit exclusive receiver and possible replacement on both exits.

## Native ownership and initialization
* `GetEnumerator` can fail before there is anything to dispose. After success
  run `MoveNext` then `Current`. Dispose once on exhaustion, failed step,
  early exit or owner release, marking the enumerator ended first. Apply
  shared release error priority. Omit an implicit step or disposal that
  needs an acknowledgment at a site with no source spelling. Foreign
  `IAsyncEnumerable<T>` without immediate close is refused at its use (CSHARP_LINK).
  Generated async sequences are covered by part 5.

* Take a snapshot of a foreign error's text at arrival. Translate declared
  failures and preserve caller ownership as in parts 3–5. A wrapper for
  input conversion cleans any constructed elements on a partial failure.
  Establish all transfer obligations before the first fallible conversion.

An IDisposable receiver owns the managed Text cells for its
immutable borrowed string results. Reuse equal snapshots by ordinal
comparison. Drop the lookup before receiver disposal or detachment. The shared
loan limits their use. A scalar sequence can cross through IEnumerator
with exactly one owner of disposal, including on early close.

## Native signatures across modules
Use part 1 for required providers, including layout references without calls.
Inspect evaluated Compile items except prior output. Scope linked sources by project and framework with applicable Using items, language version and effective defines. Read resolved project edges and nearest frameworks from the restored graph. Respect ReferenceOutputAssembly and DisableTransitiveProjectReferences.
Do not execute targets to manufacture missing facts. Use part 7 for stale inputs. Require the pinned SDK and pack for app and suppliers. Check owner array element types.
Fieldless copyable values require public unmanaged non-ref structs. Reject positive arrays of unknown stride.
Check file, declaration and public field defects at the declaration. Have Roslyn bind the exact closed call for generic constraints.
Keep each demand site with its selected binding through adapter creation and inspection in that order. Check each closed ABI at its first use. For `id<int32>(1)` then `id<string>("x")` an incompatible second substitution gives CSHARP_LINK at the second call. Test id<int32>(1) against where T : class too. The SDK binds the implementation with generated types.

Read named scalar constructor fields in order. Only a value copy gets independent storage.
For each exclusive receiver follow the write effect of the selected exit. Free functions returning tuples keep positional mapping.

For optional arrays distinguish absence from a present empty array in both
directions. Convert a successful managed task carrying an array or a CLR
handle on the owning dispatcher. Until delivery the managed result belongs
to the provider. Abandonment must not construct a managed list or acquire a retained owner.

A list of managed references crosses as a CLR array. Import and export
ordinary references. Preserve independent array storage when specified.
On failure release owned elements of a partial conversion, never a
borrowed object. Apply the same rule after awaiting a native task.

## Synchronous span inputs
For native read results with verified origins, copy Boolean or numeric scalars per part 3.
A read Slice<string> requires ReadOnlySpan<string> over converted strings for the call.
Only the visible elements are converted. The span requires no second copy.
For a read loan of text or a byte list, allow a native source signature
to choose `ReadOnlySpan<char>` or `ReadOnlySpan<byte>` when the operation
is synchronous, the parameter has `escapes: "no"` and it is not retained.
Use ResultBinding and the input retention rule. A result loan from that
input excludes this conversion. Text spans count UTF-16 units and list spans
cover only the live elements. Keep the owner alive for the call. Check the
CLR length before constructing a span. Excess exhausts resources as in part 2.
A string parameter can reuse an entire backing string. Otherwise supply the exact range.
The C# call resolves the conversion from a stack-only argument. An ambiguous
overload requires a unique supplier method. Assembly descriptions still
use the selected metadata signature.

## Source member identity
Use `External.declaringClass` for a static member even if that class has no closed layout. A receiver denotes an instance method and `constructs()` denotes a constructor. The overload index comes from the complete source family and can identify a refusal. C# methods retain their common name. Select the member by the closed argument types and passing modes. Never renumber the family from reached applications or parse an opaque rules id.

### Owner delivery and optional callback arguments
Keep disposal until adoption. A detached recipient disposes a late result once.
Foreign.End detaches before Dispose and captures its exception as Fault.
Clean up failed adoptions. For an array of owners release the imported prefix
and dispose the unclaimed suffix. For cb(s,t) protect ownership through handoff.
Preserve optional text presence independently of its value, including empty text.

## Platform services
Apply [HLD §9](../HLD.md#9-dependencies). A proposed entry needs the exact symbol, argument widths, extent, encoding, limits, ownership, lifetime proof and matching release. Preserve cleanup and writebacks on both exits. Neither a package nor its caller may pin a buffer or use an unchecked access.

## 13. Types reached through another signature

When the project asks for member names, close the imported types over
their checked signature dependencies. On each newly reached CLR type
provide those instance members, including inherited members, under the
same assembly and type identity as an explicit import. Charge the normal
budget, reject the same unsupported signatures, and visit each identity
once. Names reached this way do not become exports of the original
namespace. Process references from members of these types in turn.
For example File.Open returns a FileStream whose inherited Dispose and
own SetLength must resolve without an independent FileStream import.
Do not enumerate the entire surface of dependencies for an empty request.

The array head with owner System.Array and its typed get, set, length
and toList operations has one identity, including when named explicitly
as ClrArray in System. Bind the same head for references in all modules.
Prefer direct handle passage where identity matters. Additionally, for
a by-value, non-null vector parameter with a direct primitive element,
offer an owned list input at the identical native signature. Transfer
its elements to one fresh managed array at the boundary. Keep the
ordinary handle overload. No writeback, borrowed list, returned loan,
ref parameter, nested array, platform object or implicit shared owner
may use this form. Check the complete signature and overload ambiguity
rules for each form. Native code may retain the transferred array.

A concrete enum with a supported integral value__ field has one
additional value constructor with exactly that field's width and sign.
Keep the field private. Derive the conversion and signature from the
selected enum definition and issue an integral-to-enum conversion
to that exact native type. Do not introduce conversions between enums,
infer a numeric base from the first constant, or narrow a wider input.
A named constant still uses the selected metadata field directly.

## 14. CLR parameter names in descriptions

An assembly call is positional. A metadata name is not a source binding.
Give each visible input a unique legal argN name by its position after
hiding out parameters and omitted defaults. Apply the same numbering to
callback and expanded inputs. Use exactly those labels in origins.
Keep this for the receiver. Preserve the original CLR signature, member,
argument order and output field names. Never publish a reserved word like
arguments as a binding in an imported constructor. This matters even when
only a different overload of the same constructor is called.
