# 6. Libraries

[Part 6 bindings](06-bindings.md) covers the concrete CLR adapters.

The reader reads metadata bytes before checking, without loading assemblies. The emitter takes checked external ids and native links.
Use the checked program for meaning and the writer interface for selection, Supply, demand, projections and sites.
Apply reader policies only before checking. [Our packages](../../docs/libraries.md) use this interface.

## 1. Files

Part 1 owns the file inventory including `reader/packages/` for assembly identity, images and tables. These modules depend only on the shared public reader interface and platform services.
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
The selected provider owns its SDK references. Apply the
[dependency rule](../HLD.md#9-dependencies) to every transitive asset.
Neither the reader nor the writer adds a native package dependency.

### Authored native declarations

Use the [shared contract](../../../../docs/handbook/modules/external.md)
on the declaration. For example, a synchronous digest that reads the
bytes only during the call has this declaration.

```ts
import { attr, native } from "lang:attributes";
attr(native({ thread: "program", requires: "nothing", fails: true, reenters: false }),
    { bytes: native({ escapes: "no" }) });
export declare function digest(bytes: uint8[]): string;
```

The shared compiler binds each member and parameter once. Keep thread
capabilities on the class. Pass the selected text intact, including the
markers, in the bootstrap and native command. Link the implementation by
module identity. Neither path extracts or reapplies authored facts.
CLR metadata describes imported declarations only. Both routes deliver
the same checked contract through `external(id)`. Keep selection, adapter
layout and emission independent of the route. Reject conflicting suppliers
at admission before choosing a C# form.

For the portable source inventory, key authored modules by their full
source paths. Require their inline text to equal the UTF-8 file bytes
after decoding. Apply the same rule to the injected format module.
Keep the pinned seed inventory separate. Use a module's source identity
unchanged all the way to bootstrap host selection.
Pass authored modules to the JavaScript collector with `named: null`.
Only a programmatic reader supplies named operations. An absent field
is not the collector’s discriminator for authored bytes.

A checked `binds` reference to an explicit native import uses the
reader's original link id and class identity. Publish a native shape for an unambiguous SDK source definition,
including its formal slot count. Keep the typed description for ordinary
imports. Shared selects the form at the use. The authored declaration
supplies the contract for a shape. Check the closed CLR signature,
parameter modes and mandatory reader constraints before emission. Use the nonreceiver input's
checked bound to choose the [bounded ABI](05a-executor-boundary.md#bounded-native-inputs).
Keep aliases and independent uses of the imported symbol distinct.
No new runtime keys, inferred companions or private catalog names.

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

The bootstrap reads files, hashes their bytes and decodes restored JSON through the host. Only the reader in Tsonic interprets PE, metadata,
attributes and signatures. It accepts bounded file images, maps RVAs only within backed section data and refuses an invalid index or
unsupported table layout. Compressed metadata uses ECMA-335 partition II table numbers and heap flags. Parsing runs no SDK, reflection or assembly
resolution hook. Report the path of a bad image. Omit an unrepresentable member independently. See part 7 for trust in project evaluation.

Describe the requested declaration inventory before emission. At emission use only selected link uses. Follow a closed source component by the
supplied type path. For `xs:string[]` an adapter can require `string[]`.
Keep CLR signature substitution and assembly identity in the provider.
The [reader](../../../../docs/guide/frontend.md#external-functions) limits the graph for the whole project to 512 MiB of assembly images
and 16,777,216 index and member work units. Coalesce all uses of one namespace before publication, describe a referenced type only once by assembly identity and use
`refer` for its type-only imports. Keep provider paths for build inputs.

An assembly lookup indexes source spellings separately from metadata names. Keep the declaring type on inherited links. Visit nearer types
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

Index public names across the restored set by namespace and case-sensitive stem.
Keep `Outer+Inner` for a nested definition, reference, file association and link. Render it as `Outer.Inner` only in C#.
Use `Outer_Inner` only as the Tsonic spelling. If another public CLR path projects to that spelling, retain
a collision at that name, also across two files. Do not lose either definition or other usable members.
Check an unambiguous nested call and the collision with a top-level `Outer_Inner` from a second file.
One index names requests, declarations, references, receivers and signatures. Keep the original CLR name on the link.
With Box and Box<T>, expose Box and Box_1<T>. A lone Box<T> has no suffix. With only generic alternatives suffix each.
If the projected name already exists, refuse the collision. Never silently choose a different declaration.
Describe each answer with the declaration, facts and reason for each omitted item or input. Test both Box arities together.

A signature may name two types with the same simple name from
different namespaces, including IList and IList<T> in Socket.Select
and its neighbours. Keep the requested name and arity for declarations
in the requested namespace. For a different namespace use a private
local alias keyed by the full indexed metadata path. Allocate once
per restored set in assembly and definition order. Avoid collisions
with all projected names in this module, including arity suffixes.
A reference-only module can use private aliases throughout. Use the
same scope for form text, heads, references, receivers, constraints
and base conversions. Send the alias and the original type identity
together to refer. Never change the CLR link or disambiguate a real
conflict of two assemblies this way. Test a single module mentioning
both generic and nongeneric IList and a local type beside a namesake.

## 5. Forms

| Native form | Description and conversion |
| --- | --- |
| Signed and unsigned 8, 16, 32 and 64 bits, `Half`, `float`, `double`, `bool` | Exact language width and kind. `char` is a `uint16` unit, `nint` and `nuint` use 64 bits on both hosts. A bfloat16 payload needs the explicitly agreed native representation. |
| `string` | Tsonic `string`. Convert once at the boundary, validate incoming units. No loan points into a converted string. |
| `object` | An opaque CLR Object handle. Use a nullable arm when allowed. Keep its reference identity. |
| Nullable value or nullable reference | Union with `null`. Without evidence allow null on output and require a present input. Preserve nullable context, attributes and nesting. Omit a form that collapses two states. |
| Class or opaque reference | Handle with identity. Preserve reference identity and base conversions. A field-only options type with independent values can use category value when proven. An optional field absent at the call is omitted. |
| Struct with hidden state, including decimal and wide native integers | Store the declared CLR struct directly. Keep value-copy semantics even if fields include references. A changing receiver is `mut`. An enum is a value with constants, exact width and `with` and `has` for flags. |
| Interface | Include required members. Default implementations stay on the concrete class. Use a handle if any requirement cannot be described. Use `InterfaceLayout.requirements` and `Delivery.methods` by id for a program implementation that can cross safely. |
| Tuple | Use metadata names or `first`, `second` and successors. Keep nested elements in field order. |
| `in`, `ref readonly`, `ref` | Loan for reading or change as appropriate. Pass the actual place for change. A read-only result of number or text is copied. Other loan results require provable origins and a stable representation. |
| `out` | No input. A single out with no return becomes the result. Otherwise make the record of named outputs and `returned` if present, on normal completion only. Omit a name collision or a field the record cannot own. |
| `ReadOnlySpan<T>`, `Span<T>` | Read or mutable slice for binary-compatible elements. Borrow the exact storage for the synchronous scope. For a writable span state `contents` on both exits under the external contract. A writable `ref int` permits `replace`. For a returned slice require a named, stable source, valid bounds and no stronger lifetime. |
| CLR arrays | Identity-preserving native handle with indexed methods and explicit conversion to a list. A declared by-value copy maps to a fresh array of converted elements only where the signature and effects permit that copy. |
| `Task`, `Task<T>`, `ValueTask`, `ValueTask<T>` | `Task<void>` or `Task<T>`. Only owned task inputs. Observe a value task once. The declaration’s fails flag covers creation only. Translate a declared fault at delivery even when creation cannot fail. See [part 5](05-tasks-and-threads.md). |
| Enumerator | A `GetEnumerator` method giving `Sequence<T>` with make, advance and close links. A count and value indexer alone do not give `Indexed<T>`. |
| Delegate, event | A function type when invocation, thread and lifetime are known. Expose subscription as a method returning a removable handle when deterministic release is guaranteed. |

Keep overloads for omitted trailing defaults. For a `params` array,
provide individual overloads for zero through eight trailing arguments
as an initial reader policy, and a list form for any count. Test the
boundary and overload collisions before fixing that expansion limit. Include inherited members. Map properties
to read and write overloads, indexers to `get` and `set`, extensions to
functions with receiver first, operators to supported operators or named
methods. Never print an operator metadata name as a C# method call.
For example, BigInteger.op_LeftShift has no such call. Preserve an
omission with the operator's name and reason unless a supported
operator expression can select that exact method. A public method
without SpecialName keeps its ordinary name, even if it starts with
`op_`. A constant without a known value or a changing static property is
a read method. Use closed substitutions and enforce every native constraint. Never equate CLR types by projected spelling.
A direct parameter of the declaring type, passed by value, transfers
its contents. A constructor, setter or Add(T) may keep that value even
when it returns nothing. Apply the same rule to a direct method type
parameter passed by value when a type parameter can be returned.
Even a lookup such as Contains takes ownership of a class without Copy,
because the metadata cannot prove that the method only looks at the value.
Keep the specified loans for in and ref. These rules concern whole
parameters. Do not infer a transfer for a nested type argument.

For a type parameter result name possible origins per the external
contract and set escapes to result for exactly those slots. For example,
Single<T>.Echo(n: owned<T>) gives origins<T, this | n>. The input can
supply carried origins, never a loan of its own slot. A getter gives T
from this alone. The CLR still needs a supported representation and
a valid contract for every retained owner.

A static operation that constructs a generic CLR owner solely from
by-value CLR scalars and closed, copyable, non-generic managed handles that are not owners has no caller
loan to carry into that owner. A CLR reference passed by value gives the
callee its own reference to the object. The closed handle has no payload
position for a Tsonic loan. Record the empty origin set explicitly on the
constructed result. The inputs keep their no-escape guarantee. Do not infer this for receivers,
by-reference arguments, callback or type-variable inputs, or out results.
A method that returns a type parameter directly retains the rules above.

A managed owner differs from a copyable handle. A result can still use
a resource of the caller even though it holds its own CLR reference.
For a static generic owner factory whose other arguments are independent,
keep an owner argument as a possible source and state the same escape on
that slot. For example a reservation that uses its caller's registry can
depend on that caller. Do not discard that dependency as a scalar copy.

**Native arrays.** Use the declared retention of each input. Borrow stable, compatible live ranges only for synchronous nonretaining span calls. Part 2 covers stored slices.
Keep identity for mutation, retention and alias observations regardless of spare capacity. Require permission to copy or consume. Follow checked failure actions for partial imports and held claims.

| Selected boundary | Tsonic | C# and observable result |
|---|---|---|
| ReadOnlySpan<int> | `read(xs.slice(i,j))` | `Host.Read(s.ReadOnlySpan())` borrows the exact slice without copying. |
| Span<int> | `edit(xs.slice(i,j))` | `Host.Edit(s.Span())` borrows writable storage. The caller sees changes. |
| int[] by value | `send(xs)` | `Host.Send(Arrays.Export(xs))` copies only live elements where all required observations agree. |
| int[] by transfer | `take(move(xs))` | Transfer a detached exact-length array only where identity and the contract permit it. Otherwise copy the live prefix and consume the input once. |
| int[] with visible writes | `const h=xs.toArray(); Array.Reverse(h); h.get(0)` | `toArray()` copies the live elements once. `System.Array.Reverse((int[])h);` reverses that same array. For [1,2] h now starts with 2. Reversing another copy would leave 1. |
| int[] result | `const h=fetch(); use(h); h.toList()` | `var h=Managed.Required(Host.Fetch()); Host.Use((int[])h);` preserves the retained array. Only `toList()` copies it back. |

### Inherited members and explicit enumeration

Walk the declared base first. For an interface also visit the inherited
interfaces named by its InterfaceImpl rows. Visit each identity once
within the reader budget. Keep declarations on the most specific owner
and retain the declaring link for each inherited member. Never import a
constructed base until its substitutions are known. Never invent a member to
widen a reference. When an operation requires a base reference, a
library can supply a typed CLR function that does the operation.
Project `System.Object` once as a named native handle, preserving the
parameter's nullability. Use the same projection for inputs and results. A conversion from a more
specific CLR reference or a boxed scalar requires that exact supported
conversion in the selected signature. A missing parameter and a null
reference remain distinct. Never infer a host conversion from a package
class name.
For CLR enum values only, supply the external contract equality fact. Native ==
and != compare underlying bits including aliases and unnamed values
without calls, retention or failure. Expose the inherited Enum.ToString
method with its real contract, for example to report the architecture
of the current process. Never infer equality from ToString or Equals.

The nongeneric IEnumerator and IDictionaryEnumerator contracts have no
Dispose. Project a GetEnumerator returning either interface as an ordinary
handle with explicit operations, each subject to its own checked metadata.
For example, an environment snapshot exposes IDictionary.Count through
ICollection and IDictionaryEnumerator.MoveNext through IEnumerator. Its
Key and Value are managed objects. Check both as text. Never claim a
Sequence contract from these declarations. Keep the complete safety and
disposal checks for implicit iteration.

### Changing methods

`this: mut<T>` on a method of a CLR struct passes the location of the
value by `ref`. On a CLR class it states that the object changes, so the
handle itself is passed by `in`. Any other changing input of a handle type
has no CLR form.

### Indexed properties

For an instance Item accessor with one or more index arguments, record
indexed access separately from ordinary property access. Check the exact
getter or setter signature. Print get(i, j) as receiver[i, j] and
set(i, j, value) as receiver[i, j] = value. Use the already evaluated
receiver, indices and value once in their original order. A property
named Item with no indices stays an ordinary property. Test reads on a
network interface collection and a SocketAddress and a write on a
private SocketAddress. An ordinary method named get remains a method.

### Adapter selection

Keep the token and selected passing on the link, including in, hidden out positions and params count or list.
Check the closed native signature in its original order. An in input matches &T and passes the exact T by in.
Use its argument cell directly or name the converted value once. Source ownership is unchanged.

For direct scalars preserve the selected CLR identity through projection. The
same source type can describe IntPtr and Int64, UIntPtr and UInt64, or Char
and UInt16. Validate each against its exact signedness and width. At a
by-value or in call convert once to nint, nuint or char in checked context
and convert direct results back to long, ulong or ushort. For instance,
SafeFileHandle(int64(fd), true) selects the IntPtr constructor even though
the source argument is int64. A scalar conversion supplies neither a mutable
alias nor a right to access memory. Keep the full signature check and the
selected operation's existing preconditions.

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
An imported .NET method, constructor or field can run on any thread. Include array operations and default construction. Only the call gets this fact. Keep transfer, sharing, callback and cleanup requirements on the values.
Apply the external contract to every member. Read System.Runtime.CompilerServices.MemorySafetyRulesAttribute on the module.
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
needs closeMayFail for Dispose. Send that error to the closer. After detachment,
use the package delivery of part 5 §9.
Report a missing edge with CSHARP_LINK at the use. For example, readAsync(): Task<string> needs failslater even with fails false.

For registration keep the callback on its designated thread until
detach. Preserve the selected executor through delivery. Cancel through
the declared owner and release an unused registration on early close.
Retain each owned input until completion or confirmed cancellation.
Posting a notification alone transfers no disposal right. A late post
cannot invoke a retired callback. Apply [part 5](05-tasks-and-threads.md#9-results-from-outside)
for the actual completion or disposal.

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
Constructors return void in metadata and deliver the constructed type.
The assembly reader uses the defining CLR type to distinguish a value from
a reference, including a struct without visible fields. An enum alone gains
the enum equality rule. Preserve separately declared ownership. A value
receiver names its actual location throughout a changing call, even on a
failure. No boxed temporary or delayed write back is needed.
Use an ordinary managed reference for reference identity, including ClrArray,
and project the exact CLR type at each use. Use null itself for an absent
reference and Nullable<T> for an optional CLR struct. Validate required
references on import. For a non-retaining ReadOnlySpan<string> borrow the
exact validated range synchronously. Close T parameters from the declaring type separately from M parameters
of the selected method. For `let b=a.clone(); b.inc()` copy the struct to
b's distinct cell. Pass its actual field by ref on success and failure.
Respect both write effects. For an omitted suffix compare the selected prefix
and let the C# call use the declared defaults. Keep the complete signature
and omitted count in the supplier identity.

Keep the required InAttribute on a byref result as `readonly&` in its
signature. Reject unknown required modifiers. A declared read loan of a
CLR handle requires that exact result and a checked loan origin on a
provider receiver or parameter. Evaluate the method once and lend the managed
reference with its original identity. The source owner keeps its release duty.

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
of plain scalars or strings. Use the same nullable scalar and reference representations
on both sides of the last conversion. For a task reading a public input, put the converted
value in a managed cell before lending it. The wrapper awaits the
published task, then performs visible ends in reverse input order. Closing a publication closes its producer before cancellation
is delivered. No pointer into a managed async frame crosses a wait.

The command assigns assembly descriptions the package instance defined
by assemblyInstance. Select object for an assembly handle, or object? where it can be absent.
File declarations also have external IDs. They retain their provider's
typed representation. Any raw pointer use belongs to the package of part 10.

## 8. Common step

Import a source by its explicit relative name including `.cs`. Use the
same SDK metadata, selected identity, conversions and signature checks
as for a referenced assembly. Restrict each file's exports to the types
declared there. Add the actual source once to its project. Neither a
matching stem nor a package name supplies a declaration. A declaration
without a described operation, explicit native link, checked runtime
binding or foreign binding has no implementation. Report CSHARP_LINK at its use. Keep
package roots for dependencies and native images. Use the shared
`autoImport` list verbatim, with language defaults only when omitted.

* For a static literal field of a CLR enum returning exactly that enum,
  report fixed, total, non-reentrant and without a precondition. Keep its
  field identity, native width and evaluation point. Print `FileMode.Create`.
  Properties, ordinary fields and payload constructors remain operations.
  Put method and constructor input attributes on the parameter named by
  the shared subject in the exported declaration. Skip the receiver when
  numbering written inputs. Never apply the marker to the forwarding call.
* Carry `char` as `System.Text.Rune`. Text advance already produces the verified scalar
  bits. Preserve these bits from literals to switches, ordering, zero
  initialization and `.code`. Use four bytes in arrays and records.
  Convert `code8` through a checked signed eight-bit bound and `code16`
  through a checked unsigned sixteen-bit bound. Above 127 or 65535
  respectively take the conversion-range failure at the call, with
  normal unwinding. Keep CLR System.Char a UTF-16 code unit with the
  uint16 surface, converting at the boundary. Omit indistinguishable
  overloads with a reason.
* Whole-input hashing and key derivation use ordinary static CLR
  operations on call-duration ranges and return fresh bytes. The
  platform never exports an incremental handle. The common incremental
  state keeps the shared transfer contract. No file or package receives
  special thread facts.
* In the generated body, express comparison of a stable floating value
  with itself by its NaN predicate or the negation. Never fold distinct
  reads of a place or repeat effects. Keep activation storage only for
  materialized slots. A loan replaced by its binding needs no independent
  unassigned field. Preserve storage for inputs, captures, results,
  surviving addresses and cleanup on all exits.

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

## 10. Referenced source types

The command gives the reader the installed packages of the question.
A described signature can refer to a type exported by a source module.
Use `referSource` with its exact instance, module and export. Neither
a runtime key nor a spelling can establish the type. Keep references
between described modules on `referTo`.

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

Part 1 owns public identity and `selection.facts.names`. For the CLR spelling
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
A bfloat16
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

Use [part 5a](05a-executor-boundary.md) for exported executor needs.
Lifetime notification, listener installation and exit are ordinary
selected package operations.

An embedding API may register a validated source owner for a module.
Select by the program's external ID. The command qualifies source
owners globally. A test provider in the generated namespace has a
relative owner. In either case apply the same supplier uniqueness,
reachability and native adapter rules.

For the used applications in part 1 use the writer interface `Supply` once. Report
`repeated` or absent `at` as CSHARP_LINK at the first provider use. Name
the external id and ask for removal of duplicate suppliers or addition
of a matching one. Use one link per id for all substitutions. A file handle without arguments
uses a managed root. A noncopyable platform owner can have private
representation fields. They describe containment. Its IDisposable provider
owns the actual layout. Dispose has no entry to a generated item policy.
For each selected Type of a generic platform owner check the closed owned
fields with Facts.hasDuty. If any has a duty, give CSHARP_LINK at that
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
alias under the external contract. For BitConverter.TryWriteBytes use `Slice<uint8>`
there and keep `mut<Slice<uint8>>` on the supplied overloads.
For a direct Action, Func, Predicate or compatible
delegate, expose an owned function and assume retention, reentry, later,
foreign, repeated and overlapping invocation unless a narrower contract
is established. Accept native handling of failures. Keep unsupported
nested or by-reference delegate forms unavailable. A mutable struct method
uses an explicit exclusive receiver and possible replacement on both exits.

Continue with [native ownership, signatures and target bindings](06-bindings.md).

### Returning a public read

The CLR forwarder reads a returned reference into a local while the
argument leases are live. Convert that value directly, including text
and small records. Only an owned result transfers a duty to the caller.
