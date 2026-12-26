# 6. Libraries

The reader runs before the shared check. It reads metadata as bytes without
loading assemblies. The emitter consumes the checked external ids and the
selected links. [Part 14 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md)
owns the meaning and validation of facts. The reader cannot add a language
rule. [Our packages](../../libraries.md) use this same interface, including the [worker transfer and TLS rules](../HLD.md#4-native-forms-and-necessary-differences).

## 1. Native files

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
Use `plan.native` for the physical path. The rules file shares the native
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
* Derive a public static class from the logical
  module path without its extension. Replace each slash and each character
  outside the C# identifier alphabet by an underscore. Prefix an underscore
  if the first character requires one. Escape C# keywords with `@` in text.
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
  of `readonly`. Positional tuple products need no named type. The temporary reader never builds or runs supplier code.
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

## 2. Inputs and lookup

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
   package’s own .csproj for native work, use its restored NuGet assets
   for .NET bindings and check the project reference in restored assets. Never infer Tsonic imports from NuGet names or assets.
   The shared command resolves relative names, library names, ambient names
   and visibility. For example an absent `node:fs` gives LINK07. A bare
   namespace is passed to the platform after shared lookup.
   The provider project owns native dependencies and their versions. Packages ship c-ares and nghttp2 (ABI 14, version 1.69 or later) for linux-x64 and osx-arm64. Only globals-csharp ships libcrypto 3 for osx-arm64. Node-csharp depends on globals-csharp and uses the same file. Store shared libraries under `runtimes/<rid>/native` and include their licences. Build from pinned releases with checked SHA-256 values. The package check verifies the files and versions. Load bundled libraries on first use only from beside the program. Report the requested operation and missing library directly. Linux uses the system libcrypto.so.3. Updating bundled OpenSSL for a security release requires releasing only globals-csharp again.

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

## 3. Identity at generation

Read package and project identities from restored assets. For a referenced
native npm provider compare its resolved project path with the installed
instance. If missing, name the exact `dotnet add reference` command and
restore. Match external metadata by full identity. Preserve distinct
compile and runtime assets and report conflicts with both origins.
The user builds provider projects via project references. Neither their
implementation assemblies nor a local assembly are inputs for binding
Tsonic source declarations. The SDK owns C# compilation and diagnostics.
Use distinct qualified supplier names. A project reference alone cannot disambiguate two equal global names.

## 4. Description and boundary types

Names retain case. Use `Outer_Inner` for a nested type. Add the arity suffix
only where several arities have the same name (`Comparer`, `Comparer_1`).
An existing name at the resulting spelling makes that item unavailable.
Keep the original native name in its link. Describe every answer with
the declaration, facts and reason for each omitted item or input.

| Native form | Description and conversion |
| --- | --- |
| Signed and unsigned 8, 16, 32 and 64 bits, `Half`, `float`, `double`, `bool` | Exact language width and kind. `char` is a `uint16` unit, `nint` and `nuint` use 64 bits on both hosts. A bfloat16 payload needs the explicitly agreed native representation. |
| `string` | Tsonic `string`. Convert once at the boundary, validate incoming units. No loan points into a converted string. |
| `object` | `Unknown`. Box only here when necessary. Keep the distinction between absence in the box and an absent box. |
| Nullable value or nullable reference | Union with `null`. Without evidence allow null on output and require a present input. Preserve nullable context, attributes and nesting. Omit a form that collapses two states. |
| Class or opaque reference | Handle with identity. Preserve reference identity and base conversions. A field-only options type with independent values can use category value when proven. An optional field absent at the call is omitted. |
| Struct with hidden state, including decimal and wide native integers | Handle without identity. Keep value-copy semantics even if fields include references. A changing receiver is `mut`. An enum is a value with constants, exact width and `with` and `has` for flags. |
| Interface | Include required members. Default implementations stay on the concrete class. Use a handle if any requirement cannot be described. Use `InterfaceLayout.requirements` and `Delivery.functions` by id for a program implementation that can cross safely. |
| Tuple | Record with the names from metadata or `first`, `second` and successors. Flatten nested tuple storage without changing field order. |
| `in`, `ref readonly`, `ref` | Loan for reading or change as appropriate. Pass the actual place for change. A read-only result of number or text is copied. Other loan results require provable origins and a stable representation. |
| `out` | No input. A single out with no return becomes the result. Otherwise make the record of named outputs and `returned` if present, on normal completion only. Omit a name collision or a field the record cannot own. |
| `ReadOnlySpan<T>`, `Span<T>` | Read or mutable slice for binary-compatible elements. Borrow the exact storage for the synchronous scope. For a returned slice require a named, stable source, valid bounds and no stronger lifetime. |
| CLR arrays | Identity-preserving native handle with indexed methods and explicit conversion to a list. A declared by-value copy maps to a fresh array of converted elements only where the signature and effects permit that copy. |
| `Task`, `Task<T>`, `ValueTask`, `ValueTask<T>` | `Task<void>` or `Task<T>`. Only owned task inputs. Observe a value task once. The declaration’s fails flag covers creation only. Translate a faulted completion at delivery even when creation cannot fail. See [part 5](05-tasks-and-threads.md). |
| Enumerator | A `GetEnumerator` method giving `Sequence<T>` with make, advance and close links. A count and value indexer alone do not give `Indexed<T>`. |
| Delegate, event | A function type when invocation, thread and lifetime are known. Expose subscription as a method returning a removable handle when deterministic release is guaranteed. |

Keep overloads for omitted trailing defaults. For a `params` array,
provide individual overloads for zero through eight trailing arguments
as an initial reader policy, and a list form for any count. Test the
boundary and overload collisions before fixing that expansion limit. Include inherited members and `asBase()`. Map properties
to read and write overloads, indexers to `get` and `set`, extensions to
functions with receiver first, operators to supported operators or named
methods. A constant without a known value or a changing static property is
a read method. Use closed generic substitutions and enforce every native
constraint. Never conflate two native types because they have the same
Tsonic spelling.

**Arrays under the native storage model.** For `ReadOnlySpan<T>` and
`Span<T>` borrow compatible storage directly. A CLR `T[]` has a distinct
managed identity. A result is a handle. A changing array input requires
that handle. `toArray()` creates one with exactly the live elements.
`toList()` copies a handle's elements. Require permission to copy each
element or a valid consuming conversion. Preserve repeated uses of the
same handle. An operation accepting a by-value list copy can receive a
fresh exact-length array. A consuming `move` also ends the native list,
including unused capacity. Even a full native block must be converted.
No spare capacity or pointer becomes visible. Shared part 17 §5 currently
describes transfer of a full managed block. Use a copy for full native blocks too. Distinguish these array conversions
from ordinary language operations. They are boundary links.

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

A selected .NET overload must be expressible unambiguously by explicit type
arguments, argument types, access and receiver. Emit that exact call. If
metadata cannot distinguish alternatives with the same translated form,
omit the conflicting forms and give both native signatures. Also omit
subclass-dependent, dynamic, pointer, unsupported byref-like, late reflection,
dynamic-code and trimming-dependent calls without a sound static form.
An operation that could only be acknowledged at an implicit step stays
omitted. A missing class constructor carries its own reason. No reflection dispatch
or generated dynamic code in the executable.

## 5. Facts, loans and callbacks

Use the conservative values in shared part 14. In particular assume failure,
retention of owned arguments, reentry and possible replacement on both exits.
Apply `DoesNotReturn`, readonly receivers, null and by-reference attributes
where they prove stronger facts. No loan may be kept by a library or copied
out through another input. An origin from the receiver counts. A missing
proof for a mandatory fact omits the affected form. A text condition for
`requires` is a precondition the caller can explicitly acknowledge. It cannot
replace proof of lifetime, thread or callback facts.

For a module following the .NET 11 version 2 memory rules use the module
contract and `RequiresUnsafe` as specified in shared part 14. Otherwise only
the checked framework policy of that part or an author's rules for a native
file can state `nothing`. An ordinary hidden out parameter needs no acknowledgement.
The CLR supplies the reference for the call and the caller reads the
assigned value only on normal return. Exclude address-taking APIs, returned
or retained references, stored spans, unchecked memory types and numeric
addresses from the blanket framework claim. RequiresUnsafe still applies. Record the framework version, evidence and exclusions. Other modules
receive the specific condition in `requires`. A call without the required
acknowledgment is a shared finding. A one-line project setting cannot give
a package a stronger contract.

A handle alone proves no send or share capability. Use program-thread access
unless evidence admits a different thread. Arbitrary .NET delegates might run
later, repeatedly, concurrently or on a foreign thread. Omit a form with an
unsupported callback path, even inside an object or collection. An accepted
native call states each call mode, failure behavior and retention. Use
`accepts: native` where .NET can catch the callback's exception. The shared
checker enforces the contract on actual arguments. Use the shared `takes`
policy at generic and nested positions, including the distinction between
the boundary's `plain` and the language's `Plain`.

A provider captures SynchronizationContext.Current on the program thread.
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

## 6. Runtime boundary

* `GetEnumerator` can fail before there is anything to dispose. After success
  run `MoveNext` then `Current`. Dispose once on exhaustion, failed step,
  early exit or owner release, marking the enumerator ended first. Apply
  shared release error priority. Omit an implicit step or disposal that
  needs an acknowledgment at a site with no source spelling. Foreign
  `IAsyncEnumerable<T>` is omitted because `DisposeAsync` can suspend.
  Generated async sequences are covered by part 5.
* `Unknown` contains an opaque managed value, including a present null.
  `from` accepts only shared-checked inputs. `isAbsent`, `asString` and
  `asBoolean` ask only the stated kind. `asNumber<N>` requires an exact
  numeric fit, preserving negative zero and special floating values only
  for floating results. Keep unsupported kinds opaque. Construct from one eligible scalar, null or
  permitted native handle only. Never expose the contents by a type test.
  These operations cannot fail. No parsing, reflection or equality on a box.
* Take a snapshot of a foreign error's text at arrival. Translate declared
  failures and preserve caller ownership as in parts 3–5. A wrapper for
  input conversion cleans any constructed elements on a partial failure.
  Establish all transfer obligations before the first fallible conversion.
* An exported method is a public static C# method in the generated library,
  identified by module and name in the manifest. Inputs are checked for null,
  valid text, ownership and bounds before entry. Synchronous borrowed spans
  stay fixed for the call. Reject exposed loans without a verifiable C#
  lifetime, generated-private types, unknown ownership of retained callbacks,
  unsupported open signatures and exports that cannot maintain thread
  affinity. Return `Task` for a waiting entry with no result or `Task<T>` for a
  waiting entry giving `T`, under part 5. Only final
  success transfers an owned result to its caller. A program error crosses
  as a managed exception with the captured message.

## 7. Files

Paths below `libraries/` have extension `.ts`. These modules are Tsonic and
depend only on the shared public reader interface and platform services.

| Folder | Files and responsibility |
| --- | --- |
| Root | `describe` answers one question, `identity` builds keys, `reasons` owns omissions, `links` records closed conversions, `native` maps native declarations, `guarantees` records versioned framework evidence. |
| `packages/` | `sdk` selects packs, `assets` reads restored targets, `record` checks build inputs, `assemblies` resolves identities, `digest` computes content ids. |
| `metadata/` | `bytes` bounds reads, `image` maps sections, `streams` indexes heaps, `tables` owns row widths, `signatures` decodes types, `attributes` decodes evidence, `forwards` follows aliases, `members` indexes visibility. |
| Root | find and homes locate bindings, document indexes the assembly, forms translates type names, generics and nullability, signatures decodes callable shapes, overloads selects members, callbacks, interfaces and iteration describe their respective projections. |

The command translates results into the shared replies for missing modules,
described modules, items, referenced types, facts and omitted names. Link
rows keep the declaration id, declaring assembly, declaring type, native
member, signature and conversion of each input, result and hidden output,
with the lifetime and disposal evidence. They contain no emitter nodes.

### Physical reader boundary

The bootstrap reads files, hashes their bytes and decodes restored JSON
through the host. Only the reader in Tsonic interprets PE, metadata,
attributes and signatures. It accepts bounded file images, maps RVAs
only within backed section data and refuses an invalid index or
unsupported table layout. Compressed metadata uses ECMA-335 partition II
table numbers and heap flags. No reflection, assembly resolution hook or
SDK process runs. A bad image reports its path. Omit an unrepresentable
member independently of the rest of its type.

Select public names before reading member signatures. The command passes
the selected names and member spellings and applies the returned facts,
references and omissions. Keep native links outside the shared answer.
The [reader](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#2-the-interface)
limits the graph for the whole project to 512 MiB of assembly images
and 16,777,216 index and member work units. Coalesce all uses of one namespace before publication,
describe a referenced type only once by assembly identity and use
`refer` for its type-only imports. Keep provider paths for build inputs.

### Adapter selection

The reader represents each params expansion with the original metadata
token and the number of packed inputs. The list expansion builds a fresh
array. Keep the ordinary CLR array handle form. Retain hidden out slots
in native position order. Preserve generic arity and the constraint list
on the link. Omit a bound when no closed proof is available. Field reads
and enum constants use zero-input methods under the external grammar.
A CLR struct handle has no identity. A writable receiver requires
exclusive access. A project path supplied by plan.native is required
before registering a native supplier.

An assembly lookup indexes source spellings separately from metadata
names. Keep the declaring type on inherited links. Visit nearer types
first and suppress hidden signatures before comparing overloads. Resolve
each dependency by full name across the selected images. A handle
reference contributes its type head even when no members were requested.
Array links use a single ClrArray<T> identity in the answer. The command
maps that identity to the same canonical declaration across modules.

### Library attributes

The metadata reader resolves an imported marker by the full name of its
attribute class. Require a public concrete System.Attribute descendant,
an applicable AttributeUsage and supported constructors. Publish one
function declaration per constructor with the same source name and its
own typed parameter list. The shared checker selects the overload by
the number and kinds of the constants, as specified in part 27. Read
writable public instance fields and properties. Record the selected
constructor, typed positional and named arguments, destinations and
multiplicity. Classify compiler-sensitive attributes separately. A
marker never supplies proof about the program or its representation.
Publish the facts of shared part 27. The target uses the id to retrieve
the native identity and emits no runtime call.

### Selection and callback evidence

Compare overloads at the same generic arity and translated input types.
Prefer an exact declaration, then omitted defaults, then params expansions.
Within each rank a direct signature precedes a signature with hidden
out parameters. The latter owes its inputs and result to the projection,
so it cannot displace an operation that already has those inputs.
For example, Math.DivRem on two int32 values gives the direct tuple.
Two direct forms that tie remain unavailable (LINK10). Keep both native
signatures in the reason. For a direct Action, Func, Predicate or compatible
delegate, expose an owned function and assume retention, reentry, later,
foreign, repeated and overlapping invocation unless a narrower contract
is established. Accept native handling of failures. Keep unsupported
nested or by-reference delegate forms unavailable. A mutable struct method
uses an explicit exclusive receiver and possible replacement on both exits.

### Assembly call selection

Keep the resolved supplier's instance flag, member access and metadata
signature through selection. Map class declaration IDs to their qualified
CLR names. Input zero supplies the receiver on an instance call. It does
not count as a parameter in the metadata signature. Substitute whole
method parameter tokens in that signature with the actual CLR names
and compare convention, arity, input list and result before emission.
Constructors return void in metadata and deliver an object to the caller.
Use a counted Managed root for reference identity, including ClrArray,
and project the exact CLR type at each use. Keep an outer nullable tag
separate. Close T parameters from the declaring type separately from M parameters
of the selected method. Unbox a writable struct receiver into a private
local and replace its root in finally on both exits. A copy retains the
old box. For an omitted optional suffix compare just the selected prefix
and let the C# call use the declared defaults. Keep the complete signature
and omitted count in the supplier identity.

A fixed array returned by a local declaration uses the same copy as a
list. Check the declared extent before allocating or importing any
elements. This preserves the indexing guarantee used for static results
such as the four words of a file status. A synchronous never-returning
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
value in a stable native slot before lending it. The wrapper awaits the
published task, then releases each stored value before its slot in reverse
input order. Closing a publication closes its producer before cancellation
is delivered. No pointer into a managed async frame crosses a wait.

The command assigns assembly descriptions the package instance defined
by assemblyInstance. Select Managed for a handle declared in that instance.
File declarations also have external IDs. They retain their provider's
typed representation, including pointers stored in copied records.

### Export identity and internal roots

The manifest keeps the source name separately from the public method.
Use a legal ASCII identifier directly unless it begins with `Encoded_`.
For other names append each decimal scalar value
with an underscore to `Encoded`. This reserves the escape prefix, including
for a source name that looks like an encoded name. Do not normalize names.

An internal compile check selects roots for reachability alone. It emits
the same internal bodies and runtime dependencies without a public wrapper.
The command and the callable runner select exports and require a supported
public signature for each selected name. Private dependencies never need
a public signature.

Synchronous mutable parameters use CLR ref. Identical scalars pass
directly. Converted values write back in a finally after all imports
succeed and before any storage is released, including when the body
throws. A ref may enter a task body only if no reachable operation can
suspend. Perform the update synchronously before publishing its task.
Otherwise give CSHARP_EXPORT at the parameter. Index<N> uses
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
An immediate input borrows a delegate (up to 16 arguments). A
consuming single-method interface takes a delegate and ends it after
invocation or unused release. Both reuse provider dispatch. If no class
or host can supply an interface, evaluate the call inputs but omit the
impossible native invocation and callback implementation.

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

The API exposes the program's distinct external IDs. Bind one by ID to
a validated provider and member, even when a described declaration gives
the operation a different local name. A file handle with no type arguments
uses a managed root. A noncopyable platform owner can have private
representation fields. They are owned by its IDisposable provider.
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

An IDisposable receiver owns the stable native Text cells for its
immutable borrowed string results. Reuse equal snapshots by ordinal
comparison. End them at receiver disposal or detachment. The shared
loan limits their use. A scalar sequence can cross through IEnumerator
with exactly one owner of disposal, including on early close.

## Native signatures across modules

Bind providers from slots, signatures, arms and type arguments even without calls.
Inspect Compile items except prior output. Parse linked files in every owning scope with its Using items (aliases and static imports), LangVersion and DefineConstants after AddImplicitDefineConstants.
Bind ProjectReference dependencies first, respecting ReferenceOutputAssembly and DisableTransitiveProjectReferences. Use PrepareProjectReferences to select each dependency’s nearest framework. Key scopes by project and framework. Only the app and suppliers require the exact SDK and pack. Owner arrays require the declared element type.
Fieldless copyable values require public unmanaged non-ref structs. Keep explicit widths and reject positive arrays of unknown stride.
Bind signatures to SDK symbols with Types0.cs and runtime carriers in scope. Report unresolved types or differing modules at the declaration (CSHARP_LINK).

Read named scalar constructor fields in declaration order. Prepare an independent struct for instance calls.
Write back on all exits only for exclusive receivers. Free functions returning tuples keep positional mapping.

For optional arrays distinguish absence from a present empty array in both
directions. Convert a successful managed task carrying an array or a CLR
handle on the owning dispatcher. Until delivery the managed result belongs
to the provider. Abandonment must not construct a native list or root.

A native list of managed handles crosses the boundary as a CLR array.
Each element receives a separate root when imported. On a failed import
release all initialized roots. On export copy references into a new array
without detaching them. This rule also applies after awaiting a native
task. Only a generic operation with the native storage contract may
transfer an address and count. A nongeneric method that returns a list
uses the ordinary array conversion, including methods of native owners.

## Synchronous span inputs

For native read results with verified origins, copy Boolean or numeric scalars per part 3.
A read Slice<string> requires ReadOnlySpan<string> over converted strings for the call.
Only the visible elements are converted. The span requires no second copy.
For a read loan of text or a byte list, allow a native source signature
to choose `ReadOnlySpan<char>` or `ReadOnlySpan<byte>` when the operation
is synchronous, the parameter has `escapes: "no"` and it is not retained.
Use the shared result origins and retention rule. A result loan from that
input excludes this conversion. Text spans count UTF-16 units and list spans
cover only the live elements. Keep the owner alive for the call. Check the
CLR length limit before constructing a span. No managed copy is made.
An ordinary string or byte array parameter still receives an exact copy.
The C# call resolves the conversion from a stack-only argument. An ambiguous
overload requires a unique supplier method. Assembly descriptions still
use the selected metadata signature.

## Source member identity

Use `External.declaringClass` for a static member even if that class has no closed layout. A receiver denotes an instance method and `constructs()` denotes a constructor. The overload index comes from the complete source family and can identify a refusal. C# methods retain their common name. Select the member by the closed argument types and passing modes. Never renumber the family from reached applications or parse an opaque rules id.

### Owner delivery and optional callback arguments

A managed task carrying an owner keeps its disposal obligation until the
dispatcher adopts the result. A detached recipient disposes a late result
once. Adoption errors clean up the native value. A returned CLR array of
owners transfers each element into the checked list policy. On failure
release the imported prefix and dispose the unclaimed suffix. A nullable
string callback argument uses a nullable CLR string. Keep its imported
text alive through invocation and pass the checked tag or the absent loan.

## Native address lifetime

Pin only for the synchronous operation that consumes the address. Keep the exact native calling convention, width, alignment, signed length limits, callback lifetime and keepalive. Check buffer lengths and overflow before crossing the ABI. Preserve all cleanup and writebacks on success and failure. A function pointer passed with an element policy keeps its typed ABI. Dynamic code generation, managed delegate substitution and copied storage are not substitutes for a static NativeAOT entry point.
