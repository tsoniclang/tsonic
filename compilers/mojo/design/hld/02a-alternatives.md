# 2A. Typed alternatives

### Shared definitions

Use the same type parameters on the owner and its read companion, before
any origins. Choose the first binding that is consistent across all the
applications in a family.

1. Use the source alias, with its parameter names and order. For example,
   `Frame<K, V>` has an arm of type `GuardFrame<K, V>`. Its Mojo owner
   declares `Frame[K, V]` with the required bounds and stores
   `Optional[GuardFrame[Self.K, Self.V]]` for that arm.
2. For a union in an open definition, use the parameters that occur in the
   arms, in declaration order.
3. If neither binding is consistent, bind each varying payload under the
   name of its arm, in representative order.

Read the binder, pattern and application arguments through
`Definitions.union`. In the last case project each payload through
`Definitions.arm`. Match the representative's arm order when applying
the native Variant, including when a new substitution sorts differently.
A reference inside the union uses its own type parameters. A reference
from another declaration uses the arguments of that occurrence. Never
infer them by comparing closed types. Separate incompatible bounds, origins,
boxes and release paths. Ambiguous arm correspondence requires separate
definitions.

A native optional has no separate declaration. Keep its open payload
when the box decision, loan form and native release agree. Closing the
optional separately for each use would also split all enclosing classes.
On a read input infer the contained origin at the call, for example
`Optional[Pointer[Item, _]]`. This is a parameter of the routine.
An absent argument supplies a typed empty optional with static origin
because it has no loan. A present argument supplies its actual origin.
An initialized optional of a loan infers its type from the value.

### Read-only text arms

Carry a read-only text arm as `StringSpan[o]` in a read companion and
as `Optional[StringSpan[o]]` when absence is the other arm. The origin
belongs to the bytes. For a field `s` of a stored owner use
`type_of(StringSpan(self.s)).origin`. The origin of the enclosing
String can differ. A span passes through a widening unchanged. A String
or literal lends its bytes there. When constructing a Variant or an
Optional first bind the span at the chosen origin if the constructor
would otherwise require two implicit conversions. Preserve the tag,
evaluate the source once and project the span without a dereference.
Build a String for a transfer into owned storage. A mutable loan still
addresses the original String.

### Names of fields and consuming methods

Allocate a name for each closed arm in the scope of its union. Use the
type name with its closed arguments and resolve collisions there once.
The owned struct, its read companion and every projection or cleanup
use that same entry. Use the [representative tag rule](02-values.md#4-absence-and-unions) for the
checked arm. Resolve a shared arm through its open declaration and then the
representative. A conversion that changes the encoding must construct the
target from the selected payload. Never reinterpret a different set of tags.

```mojo
var item_Row: Optional[Row]
var item_Boolean: Optional[Bool]
def take_Row(deinit self) -> Row:
    self.item_Boolean^.deinit_assert_empty()
    return self.item_Row.take()
```

### Distinct scalar arms

A union of two or more different numeric or Boolean types uses a Mojo `Variant`. Include `NoneType` when absence is also possible. Keep the ordinary optional for one type and absence. A nominal shell with one payload preserves the shared type name and implicit copy convention. The only discriminator is the one in the payload. No second tag, word buffer, erased loan, ownership method or fallback conversion to bytes is part of this form.

Use the exact native type of the arm, including the width of a literal, on construction. Select with `isa[T]()` and access with `[T]` on the same payload. A multi-arm test evaluates its source once. Reading a scalar union by loan gives the value. Rebuild a different union by selecting the shared alternatives and constructing the destination with each possible payload. Evaluate a call or removal only once, including inside a conditional. A conversion that follows a narrowing may read only the alternatives allowed by the shared conversion. The last remaining alternative needs no test.

A device capture retains this type when its alternatives need no projection. Section 19 covers coincident representations. Keep explicitly declared native boundaries unchanged. Check both orders, a changing producer, a list removal, adding and removing absence, and an ordinary scalar use with no erased import.

### Coincident representations

Use section 15 for every tagged union of scalars. Mojo selects a `Variant` alternative by its type. In `Index<2> | uint32 | Index<4>`, the three values all use `UInt32`. Keep the plain number. Give each index its own named struct with a single `value` field. Two distinct entry types with native type `Int` need the same distinction. Without a collision keep the plain scalar. An index outside such a union still has its ordinary native type.

Select this representation from the full set of alternatives in each union. Reserve source names before naming these structs. Share each required struct across modules and unions. Construct it at insertion and read its field after selection. Widening reads with the source type and constructs with the destination type, including when only one side needs the distinction. Never select by numeric value. Ordinary device captures of scalars keep the same typed payload after unpacking.

Check equal values in distinct alternatives, both directions of conversion after narrowing, absence, reuse of one index in two unions and a spelling already used by a public type.

## Host storage with native destruction

For a host union with several payload types, first apply the distinct scalar rule for
scalars. If Mojo can destroy the whole value at the checked end and
no arm needs a recursive box, store a UInt32 tag and one Optional of
the exact stored type per nonempty arm. The layout of a device argument
is separate. Use the original arm number even when the native types of
two arms coincide. Zero means absence, with all fields empty. Otherwise
exactly the named field is present. A zero-size object is present too.
The ordinary one-payload optional keeps its own representation.

The companion for a read stores one native Variant. The active
alternative is a typed pointer for a borrowed place, the read form for
a self-contained loan or scalar, and NoneType for absence. Keep the
same nominal distinction between colliding scalar arms as in the
owning Variant. The payload provides the only discriminator. Test with
isa and project by the same type. No inactive arm occupies a field.
Give the companion a fresh name after public names have been reserved.
It owns nothing. Lend from the active field in place.
Keep the origin of the backing object on the loan, the element origin
on a span and the original receiver on a call. A mutable view stays a
reference to the whole owner. A field read follows the selected tag.

A read parameter accepts the origins of the actual view. Give each
borrowed arm its slot in declaration order, using the shared arm
correspondence. Keep typed tests and projection of these arms on the
view, where Self names the actual origin of each payload. When widening
a single loan, use its origin. For a conversion, name the evaluated
source once and project the origin of each common arm from its type.
The absent and scalar arms and arms without a source carry no reference,
so use the static origin only for positions with no loan. Both branches
of a conversion construct the same destination type.
Never convert a loan by copying its owner.

Construct from one evaluated argument. To widen or narrow, bind the
source once, test only the possible arms in the verified conversion,
and form only the selected destination. This also governs conversions
to and from a scalar choice or single optional. A conditional removal
from a collection remains inside its present branch. For a move, consume
the source and take only that field. For a copy, duplicate only the
selected, copyable field. The empty shell and the remaining optionals
end by Mojo's ordinary destruction. No word array, bit transfer or
conversion of an address belongs to these host operations.

Check a move-only class beside a string, a loan into the class, null,
a copy, a change, narrowing, widening, a removed element and failure.
A payload needing ordered cleanup or recursive destruction has its
own release path. Do not discard its plan by applying this case.

### Origins of optional payloads

Mojo 1.3 gives each optional's interior a distinct origin. A reference
to that value cannot claim the origin of the entire receiver. Use one
read origin parameter for each field whose read is a pointer. For a
read of stored fields, name each exact origin from the type of a pointer
to the corresponding value. These are compile-time queries. Only the
live branch may call the value accessor at run time. When there is only
one supplied backing origin, the other origin parameters can use it too. A
pointer already in the view passes on unchanged. Neither an origin
cast nor a second backing copy is part of the conversion.

## Explicit cleanup of an alternative

Use the fields of the typed storage rule also when a nonrecursive owner has a release
plan. Keep its explicit end, failure type and selected executor input. It cannot
be destroyed implicitly. A transfer consumes the chosen optional,
takes its value once, and ends the empty shell. Each other optional
which needs explicit destruction must be empty. End it as empty.
A transfer of absence consumes the shell too. It gives the destination
its absence, with no payload to end.

For release, test the tag before taking anything. End the unselected
explicit fields before invoking the checked end of the chosen value.
An exception from that end must propagate once, after all the shells
have ended. Use the existing ordered release for the value. Never
replace it with a native copy, implicit destruction or a cleanup on
the success path alone. Keep the separate work list for recursive
owners. Test two different destructors, a transfer, absence, a throw
during a call and a failing end.

## Typed fields in a release traversal

A release traversal may reach the same union again through a list
or another independent allocation. This is not a cycle of inline
fields. Use the same typed optionals when no arm needs a recursive
box. Keep the existing release work list and the checked branch order.
A step borrows the owning storage until the nested step completes.
Select with the tag and give that step the live optional value in
place. A direct end may take it instead. Absence adds no work. There
is no separate allocation for a union payload to free. Do not emit
a recursive release method beside this traversal. Check the order
of drops on multiple levels, a native payload and absence.

## Recursive owners with inline fields

Use the shared recursive ownership groups and the inline storage
edges. When a closed group consists of ordinary classes or records
and tagged unions, a cycle through a union needs a finite size. Store
the inline recursive arm as an Optional of OwnedPointer to its actual
type. Read through that owner. Its read origin is the interior of
the pointed-to value. Transfer the arm with `into_inner` exactly once.
Never separate the allocation from its owner.

For a group with no borrowed fields, no failing end, and no other
planned work entering or leaving it, the release traversal can own
all pending values. Use one stack of type numbers and one stack of
typed values per member. Each number corresponds to exactly one
unconsumed owner in its stack. Pop a number, consume its owner, run
the hook before touching fields and put the owned children on the
stacks in declaration order. The last field therefore ends first,
including its descendants. A union sends only its selected child
onward. Absence and native leaves schedule nothing. Preserve the selected executor
argument if the hook needs it.

Each entry gives the traversal one owner. No recursive native call,
saved address, untyped payload or delayed free is needed. Consume each
empty stack after the last number. The enclosing type cannot end the
same child a second time. Do not split a group between this traversal
and an enclosing release that still depends on stable addresses.
Check a chain, siblings, taking an arm, and a read before the end.

### Borrow a whole union or pass a typed view

For each read input use shared's union suppliers at the selected body and position, counting the receiver first. If every supplier provides the same whole union or a moved or copied arm with an owned backing, pass the whole union by native read. A caller with an existing owner supplies it directly. A transferred arm enters the selected whole backing once. Preserve that reference through exact forwards and local read aliases. An escaping loan still needs its checked backing. The native reference neither grants ownership nor justifies a new copy.

A lent alternative, a smaller union or an unknown supplier requires the general view even when other suppliers deliver the whole union. Keep the same contract at the declaration and the direct call. A saved view and a whole reference have different native types. Choose the representation of each binding from its suppliers and its storage, preserving saves, lifetime, origins and waits. A whole read uses the owner's tag and payload when selecting an arm. Construct a view only at a boundary that takes one.

For a direct read result, apply the same supply proof at the result
position. A whole read leaves the routine as a typed pointer to the
original owner. Read it as a place at the call, including after a
protected call. Only a consumer of an arm view constructs a view.
Use the declared loan for an unresolved result or a result that can
refer to an individual arm. A later conversion to an owned value copies from the pointed-to owner when shared requests a copy. Never take its contents through the read pointer. A label chain can exclude absence on either a constant path or a mixed path after an unguarded null arm.

A read narrowed on a proven edge and immediately widened into a call
needs one conversion. Evaluate the original read once and construct
the destination from just the alternatives common to the original,
the proven subset and the formal. The subset still excludes arms even
when the destination admits them. Reuse a read of the destination
type as it stands. Keep both observation and handoff events. A saved
intermediate, a transfer, or another checked delivery still has its
own boundary.

Pass a typed view by value at a call. Its tag and the selected loan travel together.
The callee owns only the view and never the value it names. Retain
the origin and read-only rights of the referenced arm. A stored
view can be used again. Do not change a mutable or owning input.

Mojo 1.3 can report an abandoned owner when a temporary read view
is itself borrowed by a call, the owner is consumed and an unrelated
operation returns a pointer with an unrestricted mutable origin.
This occurs even with a single integer and no recursion. Giving the
callee its own view ends that temporary at the call. Check a read,
transfer and subsequent state access in that order. Do not extend
the owner lifetime, cast a loan or add a heap allocation.

**Recursive fields.** Admit native copyable text to the same distinct
  `Variant` alternatives as scalar and nominal copies. Match the
  closed representation. A tag and typed optional fields store a
  noncopyable host choice, including a recursive choice. For a
  recursive field on a typed pending list use `OwnedPointer`. For one
  on the mixed release stack use its existing typed `Box`. Take that
  box when moving the payload. On a stacked end queue the free and
  the child in that order, so the child runs first. The read type
  follows the actual field through the same projection. Device words
  carry only the approved device layout.

### The conversions of a read

One rule decides each step between an owned union, its read and one of its arms. The type in front of the value names the origin, because Mojo converts an origin only where the target type is written.

| From | To | Form |
| --- | --- | --- |
| owned union with fields | its read | `RowOrBooleanRead[…](Pointer(to=self.item_row.value()))`. Use the exact interior origin in the result. When the selected input requires a wider origin, bind the pointer to its declared type before constructing the Variant. |
| read of a union | a smaller or larger read | Evaluate once. Test only common alternatives and repack the selected loan. For a nullable loan of one arm use `Read(x.value()) if x is not None else Read(NoneType())`. |
| read of a union | owned union or owned arm | `copied()` of the read, or `copy()` of the arm. A value that is a read by itself never becomes an owner without it. |
| view of an interface or a function | nullable view | `Optional[S[ImmUnsafeAnyOrigin]](view)` |
| owned union | one arm | the arm is taken once, after its tag is known. A type test on an owned union reads the tag of the place and copies nothing. |

A label test and a comparison use the arm: `x.value()[] == "one"`. If no earlier test excludes the absent arm, the tag is tested first.

A label test reads a named subject by its name. Carry the representation of that subject through the complete chain of labels. A whole owner uses its own Variant or stored tag. A read view uses its loan Variant. A null label on a tagged alternative tests absence without comparing the container to None. On an optional, dereference only a payload that stores a pointer. So the type of its left side is the type of the binding, and not the type that the subject delivers after an earlier label has excluded `null`. For `const word: string | null` and `switch (word) { case null: … case "one": … }` the second test is `word is not None and word.value() == "one"`, although the delivered type there is `string`. A subject without a name has the delivered type.

Test a narrowed read in its original representation when it still
contains the tested alternatives. Look up the selector in that
representation. No smaller view is needed for the test. Keep the
observation, conversion and handoff events.

```mojo
if value.payload.isa[Pointer[First, ImmUnsafeAnyOrigin]](): return 1
if value.payload.isa[Pointer[Second, ImmUnsafeAnyOrigin]](): return 2
```

Access and representation are independent. A parameter or a return pointing to the entire union is still a loan. A narrowing that yields an owned, copyable subset copies only that subset even if the source union as a whole cannot be copied. An owned source with a selected move can transfer its payload. Owning the result of a narrowing does not give ownership of the field or element it reads. When the selected input is an implicit copy, read the selected alternative and copy it into the result. The same rule applies to a read returned by a call or saved for a wider constructor. Keep the constructor input in its declared representation.

```mojo
var prior = row.current.lent()
return present(prior.copied())
```

A union whose arms hold no loan has a read without a place of its own to name, so `lent` answers it with `ImmUnsafeAnyOrigin` and not with an origin parameter that the owned type does not have.
