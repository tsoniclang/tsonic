# Ownership, places and origins

An **owner** must account for the lifetime of a value. A **place** is storage
one can read or update. A **loan** grants temporary access to a place. Its
**origin** says which storage and permissions must remain valid. None of
these words selects a stack, heap, register, pointer representation or
garbage collector.

## Values and identity

```ts
class Point implements Copy {
    x: int32;
    constructor(x: int32) { this.x = x; }
}

@reference
class Camera {
    online: boolean;
    constructor(online: boolean) { this.online = online; }
}

function example(): void {
    let first = new Point(1);
    let second = first;
    second.x = 2;
    const camera = new Camera(true);
    install(move(camera));
}
```

`first.x` remains 1. Assuming `install` takes `owned<Camera>`, the caller
cannot use `camera` afterward. Identity survives transfer. `@reference` means
single ownership of a distinct object, **not** implicit aliasing, shared
mutation, address pinning or a copy capability. Construction uses `new` in
either case. A reference owner cannot be implicitly duplicated or copied;
place the owner in `Rc<T>` or `Arc<T>` when several owners of one object are intended.
A movable owner cannot store a loan whose backing is within that owner, even in a different field. A loan obtained through a field may refer to independent storage outside the owner. Check actual backing, including indirect stores. External address stability requires an explicit binding guarantee.

### Capabilities

| Capability | Meaning | Admission |
| --- | --- | --- |
| `Clone` | `x.clone()` produces another owner. | Structural proof or a verified [explicit hook](../handbook/ownership/copying.md). |
| `Copy` | Binding may duplicate without a call. Implies Clone. | Explicit opt-in with only Copy components, no exclusive loan, observable copy or cleanup, or outstanding obligation. Scalars qualify. |
| `Plain` | Every bit pattern represents a valid value, including in device or unfilled storage. | Numbers, records and fixed arrays of plain components. A value class also needs an explicit claim and no identity, loans or cleanup. |

`Plain` is independent of the transfer capabilities. It grants no copy operation.
A fixed array of numbers is plain and still has just one owner. A value that
allows implicit copies may still have a representation that excludes some
bit patterns, as a boolean does.

[Unfilled storage](../../libs/packages/memory/design/LLD.md) still requires a full
write before the first read of each element. A raw address carries no loan.
`AllocatedList` and `AllocatedBox` hold a reading loan of the allocator
until the final allocation has been released. A slice of the list borrows
the initialized part and prevents growth while the slice is live.

Class opt-in uses `implements`. Satisfying the field conditions without opt-in
is not enough. For value classes, the derived copy operation constructs the
corresponding component copies, in declaration order, without calling the
ordinary constructor. Require that every stored component supports that
operation. No inferred user cloner, bytewise copy of resource owners, or
implicit copy of reference counts. Custom cleanup and mandatory completion
exclude structural copy. Explicit copy of a view never copies the referent;
only shared loans may duplicate, retaining all origins. Implicit copying
is a semantic right, not evidence that a large physical copy is cheap.
Copying through a direct read alias of a view retains the loans in the
view. The alias must remain valid for the read. The copy does not
require the original view's storage to survive that read.
The compiler may elide unobservable copies, never alias independent mutable
values. No size or target heuristic changes the capability.

An external class promising `Clone` without `Copy` must declare a public
`[operators.clone]` method. Check it at the declaration even when no caller
uses it. A clone calls that operation. Only a class with an implementation
in the program can derive the operation from its fields.

A generic value with conditional structural capabilities must establish
the requirement for all admitted type arguments (or constrain those
arguments). Restrictions on storage, completion and escape **always**
propagate through actual fields after substitution, even without opt-in.
A phantom type parameter not stored is not a loan. Opaque library handles
have their actual inventoried operations, never a guessed capability.

## Passing and binding

| Form | Callee receives | Caller supplies |
| --- | --- | --- |
| `p: T` | Shared read access; no transfer. | [A copy](#inputs-that-are-copied) if `T` is copied implicitly, otherwise a readable place or temporary valid for the call. |
| `p: mut<T>` | Exclusive access, may modify, must leave initialized even on error. | Ordinary expression naming a writable place. No extra marker or implicit copy. |
| `p: owned<T>` | A new mutable owner. | Fresh owned value, implicit copy when allowed, `move(place)` or `place.clone()`. |
| Result `T` | Caller owns the result. | Callee must produce it by the same ownership rules. |
| Result `borrow<T>` / `mut<T>` | Caller borrows declared storage. | Callee returns a compatible place, not an owned copy. |

`owned` is a parameter/receiver convention, not a wrapper or a redundant
owned return. `borrow` denotes an actual loan stored or returned; ordinary
read parameters use plain `T`. `mut` denotes exclusive access. A convention
cannot be nested to acquire a stronger permission. Loans are not standalone
heap objects or unconstrained type arguments. A view is a value containing
loans and **can** be an ordinary type argument subject to its restrictions.

- `let` permits replacement and exclusive access. `const` permits reads
  and transfer of an owner, not mutation of its data or rebinding. This
  applies equally to values and reference owners. A read parameter is not
  an owner regardless of spelling. A mutable parameter can replace the
  whole initialized referent but cannot leave an empty slot. A receiver
  already undergoing [destruction](RESOURCES.md) has restricted access.
- `move` consumes a live owned place, even for a scalar. `clone` requires a
  readable source and the capability. Passing a bare named nonimplicit
  owner to an owned position is an error; returning it also requires
  `move`. A fresh temporary taken directly incurs no extra copy. Reassignment
  to a moved mutable binding reinitializes it. Preserve full-expression
  temporaries until the last access in that expression; an escaping loan
  cannot extend a temporary's storage.
- An inferred binding of a borrowed **result** binds the loan, not a copy.
- A pattern on a place gives each name a loan of its own part, or a copy if
  that is implicit. A new value is taken apart as a whole: each name owns its
  part, and what has no name is released at the end of the declaration.
  A `const` binding to an exclusive result permits only read use through
  that name; it does not duplicate or downgrade the underlying exclusivity.
  Use `let` for mutable access. Explicit `....clone()` makes an owned value if
  allowed. In a value destination, a readable ordinary place may supply
  an implicit copy; an exclusive result is never silently copied to end a
  conflict. A named local declared `borrow<T>` or `mut<T>` binds a place;
  access through the name addresses the referent, not a rebindable pointer.
- A returned loan, a projection from a view, a borrow carried by an owner
  and a borrow of that owner are different. A value return copies or moves
  according to its result type. A loan return checks the exact provenance
  of every returning expression including each conditional arm.

- An unannotated local initialized by a call returning a loan keeps the declared loan. A plain written local type requests a value, as does an ordinary element used to initialize a local. When a place supplies that value, copy it if an implicit copy is allowed. Otherwise the caller must supply an owner. The same applies to a plain value result. The right of a read input is separate from whether the caller supplies a snapshot.
- Assigning to a place requiring cleanup first evaluates the replacement,
  then relinquishes any still-owned old value and installs the new one, also
  if the release of the old value fails.
  Replacing an owned view can discard its expired loans after last use.
  A write through a loan and cleanup that observes the old view both
  count as uses and require the corresponding backing to remain valid.
  A live loan forbids invalidation. A failed RHS does not undo earlier moves
  or effects. See [Resources](RESOURCES.md).
- `replace(place, value)` puts the value into the place and gives back what
  was there. It is called as `replace<T>(place: mut<T>, value: owned<T>): T`,
  where `T` is the type of the place as it was declared: a test before the
  call does not narrow the result. The place is prepared first, with every
  index checked. Then the value is evaluated. The loan of the place waits
  until the exchange: the value can read the place, as in
  `replace(this.state, next(this.state))`, but not change, move or replace it
  or anything in it. Then both change places in one step that cannot fail.
  So the old value is still there, unchanged, if the place or the value fails.
  Nothing is released. The place has to have a value. The result contains
  the old value. For [loan checking](#how-long-a-stored-loan-lasts) the
  two occurrences of the input type and the result share the same origins.
  **Reason:** behind a loan nothing can be moved out, because the place would
  be empty between two steps.

### Inputs that are copied

```ts
class Counter {
    n: int32;
    constructor() { this.n = 1; }
    add(this: mut<Counter>, k: int32): void { this.n += k; }
}

let c = new Counter();
c.add(c.n);      // k is a copy of c.n
```

An input `x: T` gets a copy if `T` is `Copy`: a number, a
`boolean`, a text, a record or a union of such types, a class that declares it.
Every other input is lent.

1. The copy is made when the argument has its turn, also of a place behind a
   loan, such as the result of a call. What a later argument or
   the call does to the place does not change it. So `pair(x, x)` is right if
   the second input is `mut<int32>`, and `f(x, move(x))` and
   `f(x, await step())` are too.
2. The function can only read its input, as before. It takes an input to change
   or to move as `owned<T>`.
3. If an origin of the result names the input, the input is lent. The signature
   says this, as in `pick(a: int32, b: int32): borrow<int32, a | b>`, in
   `adder(k: int32): (x: int32) => int32`, whose result can hold `k`, and in a
   constructor that stores a loan. **Reason:** a copy ends with the call, and
   the result would refer to nothing. A function that keeps the value itself
   takes `owned<int32>` and returns `move(x => x + k)`.
4. The type of the input decides, where the call is written and with the type
   arguments of this call. For an open type its bounds decide, also in an
   instance. So `see(k: T)` of a `Cell<T>` gets a copy in `cell.see(cell.item)`
   for a `Cell<int32>`, and a loan (`ACCESS03`) in a generic function for a
   `Cell<T>` without a bound for `T`.
5. The same holds for a call of a function value or of a method of an interface,
   by the type that is called. The declaration behind it need not agree. In its
   body nothing shows whether an input is a copy or a loan.
6. A read receiver is always lent. A changing receiver requires exclusive access. An owning receiver takes the supplied owner.
7. An async function can use such an input also after an `await`, if its
   declared type is copied implicitly.

A copy that nobody can notice need not be made. A target passes the place itself
where nothing changes it before the call ends.

### Writable storage and narrowed payloads

An exclusive grant to a place of type T permits reading **and replacing**
T. Require exact type equality after alias expansion and substitution at
the actual writable location. This applies equally to parameters, receivers,
returned or stored mutable loans, reborrows, fields and elements. Origin,
liveness and access checks are additional requirements. Inclusion can widen
a value for a read; it cannot widen storage for a write.

```ts
function clear(value: mut<int32 | null>): void { value = null; }
function increment(value: mut<int32>): void { value += 1; }

function update(value: mut<int32 | null>): void {
    if (value !== null) increment(value);
    clear(value);
}
```

Calling `clear` on a plain `int32` variable is invalid: the variable could
not hold what the callee writes. In `update`, the first call addresses the
**payload** proved present by the test. The second addresses the **whole**
union. An exact whole-slot requirement uses the whole slot even when its
current contents are known. Without the test, `increment(value)` is invalid.

A stable writable union narrowed to exactly one present alternative has an
addressable payload of that exact type. This is a projection, not a type
change to the containing slot. Require proof still valid at acquisition;
no projection from absence, several possible arms or an unstable read.
Protect the enclosing case and storage through the loan's last use, including
uses carried out of the call. Forbid switching arms, replacing the union,
moving it or invalidating its address during that time. Writes through the
grant update the actual payload even before failure. Release the grant under
the ordinary rules. No implicit runtime retest, temporary copy or writeback.

### Receivers and actual access

```ts
class Counter {
    value: int32;
    constructor(value: int32) { this.value = value; }
    read(): int32 { return this.value; }
    increment(this: mut<Counter>): void { this.value += 1; }
    finish(this: owned<Counter>): int32 { return this.value; }
}
```

A named receiver defaults to read access. `this` in the signature is the
TypeScript receiver slot, not a runtime argument. `c.increment()` requires
writable `c`. `move(c).finish()` consumes a nonimplicit owner. Unqualified
`this` in an interface self type denotes its implementing type. Apply
ordinary argument checks to the receiver first. Do not silently bind an
unbound method to save its receiver. No privilege from being inside a method.

For an [interface value](GENERICS.md#interface-values), distinguish the
**slot** from the **implementation inside it**:

- `s: Shape` can read a Tile without moving or copying it. A result
  borrowed from `this` keeps that actual source alive, not a temporary
  representation manufactured by a target.
- `s: mut<Shape>` can replace the slot with a different implementing
  class. A variable declared `let s: Shape = new Tile();` can supply that
  slot. A variable declared `let t = new Tile();` cannot: writing a
  UnitSquare into Tile storage would be unsound. Use `mut<T>` with
  `T extends Shape` for exact concrete storage. A mutable method on the
  hidden receiver acts on the existing payload, not on a widened slot.
- `s: owned<Shape>`, storage and value returns require ordinary acquisition.
  Preserve the payload's supporting grants and release exactly once on
  overwrite, abandonment or scope exit unless handed off. A concrete
  implicit copy, if authorized, happens **before** hiding the class.
  The interface does not promise copyability, transfer across threads or
  shared access. Never erase a mandatory completion that the receiver
  contract cannot discharge, or store a loan beyond its backing lifetime.

## Provenance in signatures

```ts
function select(a: mut<Camera>, b: mut<Camera>): mut<Camera, a | b> {
    return a.online ? a : b;
}

function getCamera(scene: Scene): borrow<Camera> {
    return scene.camera;
}
```

An origin is an input **binding** and, where relevant, a path into its
storage or stored loans. In origin slots names resolve to parameter symbols,
including `this`, not ordinary type names, strings or values computed at
runtime. `a | b` is a union of possibilities, not a choice the caller can
guess. The declared contract is an upper bound; every returned path's
dependencies must be included. Additional advertised origins must be eligible.
No hidden origin tag is required.

1. Enumerate borrowed inputs and the receiver. A writable source can supply
   read access; only an exclusive source can confer a mutable result. Include
   corresponding carried origins from input views. Never use a consumed
   owner's *own* storage, a local or temporary as an escaping origin.
2. For each result loan, infer one origin only if there is one eligible
   input by convention. Do not inspect the body, choose the first same
   type, favor the receiver or search private fields for an argument.
   With two candidates require a name or a set, even for different types.
   A method can return `borrow<Camera, this | backup>`. No authorized
   source is an error. Resolve returning paths against this upper bound.
   An input that is a number, a truth value or a text and is only read
   does not count if another input is eligible for the same loan. If only
   such inputs are eligible, they count as every other one. A written
   origin is always the one that is written. The signature decides this
   once: an open type counts as an object, whatever an instance puts
   there, and neither a body nor a call changes the choice. **Reason:**
   nobody means the index of `get(index: uint32): borrow<T>`, and with
   only a text the origin says what a returned function or interface
   value can hold.
3. Returning through a view input preserves its actual backing dependencies,
   not a fresh loan with an invented longer lifetime. Writing a parameter
   name in the origin slot includes the eligible carried origins for that
   result. A plain borrow of a view's own field storage additionally needs
   that view to stay live. When a signature cannot distinguish which of
   several internal loans supplies a single result, preserve their union.
   Only an **owned** input can transfer a carried exclusive loan outright;
   borrowing such a view requires a reborrow tied to the parent.
4. At a call substitute actual places and their permission dependencies for
   these symbols. A result from `select(left, right)` keeps **both** places
   exclusively borrowed through the last use. A call made with the same
   writable place twice is rejected even if the body returns just one.
   A valid signature does not license an invalid call or prove a body.
5. A returned loan may be used through the result. Using a different path
   to access the same storage is subject to the conflict rules. Any
   long-lived grant from a guard additionally depends on that guard.
   Origin inference must not turn a guard-protected field into an unrestricted
   alias merely because its backing object has a longer lifetime.

## Disjointness and reborrowing

A place begins at a binding or temporary and extends by actual stored-field
or direct-element projections, following any existing loans. Treat prefixes
as overlapping. Divergent direct value fields are disjoint. Distinct known,
valid constant indices of **the same fixed storage** are disjoint. For
nested direct storage apply the first proven divergent projection. Do not
infer disjointness from different expressions that traverse aliases, calls,
dictionary lookups, handles or arbitrary indices. A validated range is not
an identity, and no runtime test for an alias is inserted. A function that
needs two elements with unknown positions takes the array or the list and
the two positions.

| Operation against a live external loan | Shared loan | Exclusive loan |
| --- | --- | --- |
| Read or another shared loan | Allowed | Reject |
| Write, replace or exclusive loan | Reject | Reject |
| Move, destroy, invalidate address or release necessary guard | Reject | Reject |

Through the granting path, permit access only up to its authority. A child
loan may temporarily take a subset of an exclusive grant, with no new
source syntax. Suspend conflicting use of that portion of the parent until
the child's last required use (including cleanup). Shared children may
coexist. Passing a loan does not transfer its owner. A call argument loan
lasts through the call and any derived result, not merely evaluation of its
own argument. A writable receiver and an argument alias conflict as well.
A place that a call takes for change is only held until all inputs are
evaluated ([Execution](LANGUAGE.md#execution)).

```ts
function edit(left: mut<Camera>, right: mut<Camera>): void {
    let selected = select(left, right);
    selected.online = true;
    left.online = false;
}
```

Legal as written. Move the write to `left` before the last use of `selected`
and it fails. Taking another child from `selected` extends the restriction
as far as the child, not just the variable spelling `selected`.

### How long a stored loan lasts

The rule is that a loan stays as long as the variable that may hold it is used.
A release that reads a loan is also a use. A whole assignment ends the old
value after the new value is ready and the old release has run. Calls follow
the origins in their signatures.

**Exchange.** Suppose a \`View\` holds a loan of its box. The place, input and
result of \`replace<T>\` share one type \`T\`. Each output can hold the loans of
either input. Discarding the result alone does not free \`one\`.

\`\`\`ts
let v = new View(one);
{ const old = replace(v, new View(two)); }
one.n = 5;                       // refused while v is used below
return v.box.n;
\`\`\`

Use \`v = new View(two)\` to end the old loan when the old value is unwanted.

**Emptying a collection.** A method can release every element while the
variable still has the same origins. Here \`D\` stores a changing loan.

\`\`\`ts
let m: D[] = [];
m.push(new D(x));
m.clear();
x = 2;                          // refused while m is used below
return m.len();
\`\`\`

Use \`m = []\` to give the variable a new value with no loans.

**Storing a loan in a borrowed value.** A caller can take its value back
and move it. Do not make one part depend on a loan taken from another part
of that same borrowed value. The relevant owner is the nearest borrowed
container reached on each path.

\`\`\`ts
// xs is a changing loan of a list of pairs.
xs[0].b = new Many(xs[0].a.n);   // refused
\`\`\`

Use a value from outside, for example \`xs[0].b = new Many(other)\`, with an
origin the caller permits for that field.

**Projecting through a shared loan.** Taking a field through a shared loan
keeps the original loan live. A test can remove the null alternative while
the remaining choice still borrows all of \`k\`.

\`\`\`ts
const c: borrow<P | null> = flag ? x : k;
if (c === null) return 0;
const a: borrow<A> = c.a;
k.n = 3;                        // refused while a uses the loan of k
return a.n;
\`\`\`

Take the fields directly. Where \`x\` may be null, first handle
\`flag && x === null\` by returning zero. With a present \`x\`,
\`const a: borrow<A> = flag ? x.a : k.a\` leaves the disjoint field \`k.n\`
available. A holder with independent loans likewise keeps only the needed
loan when the remaining uses touch a disjoint field and no release needs
the other loan.

## Views and generic storage

```ts
class StereoView {
    left: borrow<Camera, a>;
    right: borrow<Camera, b>;
    constructor(a: Camera, b: Camera) {
        this.left = a;
        this.right = b;
    }
}

function pair(a: Camera, b: Camera): origins<StereoView, { left: a; right: b }> {
    return new StereoView(a, b);
}
```

A loan field binds on initialization. Its origin name on a field resolves
in the constructor's signature, not the module. If unambiguous
omit the name. The same field map applies to a nested view field. Subsequent
operations on a loan field address its referent, not an assignable reference
slot. Ordinary `readonly` does not grant mutable access. A stored exclusive
loan requires mutable access to the containing value to mutate through it.

A class with [several constructors](OVERLOADS.md#several-constructors) has the
names of its fields once, and each constructor reads them by itself:

```ts
class Crop {
    image: borrow<Image, source>;
    constructor(source: Image, mask: Image) { this.image = source; }
    constructor(only: Image) { this.image = only; }
}
```

- A name counts for each constructor that has an input with it. Of `a | b`
  those count that the constructor has.
- For a constructor that has none of them, the field is as one without a name:
  the one possible input, or `ORIGIN01` at the field, which names this
  constructor.
- A name that no constructor has is `ORIGIN01` at the name.

A loan in a new object comes from the inputs of the constructor that was
chosen. A type that stands without a call, as in `crop: Crop`, says which
fields hold a loan and never which constructor made the value.

`origins` is a compile-time annotation on a result (or constructed field),
not a wrapper. Its map mirrors the **loan-bearing** paths of the returned
value. Each relevant path with more than one eligible input needs an entry;
infer the rest. Use nested maps for nested fields, or one input leaf for an
entire subtree carried unchanged from that input. Fixed arrays and unions
use a conservative bound over all possible element or arm origins at that
path. Never infer that two exclusive paths are independent solely from
different field names; require actual disjoint acquisition. Unknown, missing
ambiguous or extra fields, duplicates and a body that swaps the left and
right origins are errors. A single explicit input can cover an opaque
generic carried subtree; forwarding it preserves its actual inner mapping.

A type argument can be a type that holds a loan. So a value of a type
parameter counts as loan-bearing, also if it is owned. A class that stores
`a: owned<A>` and has a second input needs the name (`ORIGIN01` without it):

```ts
class Pair<A, B> {
    readonly a: origins<A, a>;
    readonly b: origins<B, b>;
    constructor(a: owned<A>, b: owned<B>) {
        this.a = move(a);
        this.b = move(b);
    }
}
```

With one input there is only one answer, and no name is needed.

### No source

`origins<T, never>` says that a value holds no loan at all. It stands at a
result or at a field, for one input or several:

```ts
function log(name: string): origins<() => string, never> { return () => "ready"; }

class Reader {
    readonly state: origins<State, never>;
    constructor(path: string, mode: string) { this.state = new State(); }
}
```

- Nothing is inferred. Without `never` the rules above apply, also if a body
  uses none of its inputs.
- Every returned value, and every value that is stored in the field, at the
  start or later, may hold no loan. Otherwise it is `ORIGIN02` at that value.
  This includes what a closure captures and what a type argument brings.
- `never` stands alone. `origins<T, a | never>` is `ORIGIN01`.
- `borrow<T, never>` and `mut<T, never>` are `ORIGIN01`: a loan has a source.

Forwarding an owned `StereoView` as a `StereoView` preserves each
corresponding field. Both may name the same input. Rebuilding its left
field from the input's right field violates that promise, including after
moving the input into a local. Wrapping the pair adds an outer field
without changing which loan supports each side. Where a result cannot
identify a corresponding input path, keep all possible supports.

A value containing a loan depends on its backing through fields, alternatives, arrays, lists, slices, map values, generic storage and closure environments. Check that backing and the required access rights survive the transfer itself and every later use. Distinct fields do not grant independent rights over a common referent. Transferring a view consumes the binding and carries its obligations. A read-only view may support copying if all stored parts permit it. Wrapping a view cannot extend the life of its backing or duplicate an exclusive right.

Do not put a local dependency into unrestricted shared or persistent reference storage. A frame can keep only the supported dependencies defined by the suspension rules. An independent read can outlive a wrapper used to find its backing if it no longer relies on the wrapper or the right it gives.

### Loans across suspension

A live loan may cross `await` or `yield` exactly when the checker proves four conditions for every possible grant. Its backing and required parent rights survive. Conflicting access is excluded. The same place and authority remain available after movement without repeating source effects. Each exit preserves these requirements through the last use, including cleanup. Naming a temporary or assigning a local again does not by itself affect permission. An ordinary caller loan has no retention guarantee. Synchronous guards cannot cross.

A public result containing `T` forwarded from an owned parameter must
transport its actual loans **even if T was abstract** at definition.
Replacements in a mutable argument must not smuggle a shorter loan out:
the post-state must satisfy the caller's original lifetime and access
contract on success and failure. Treat an input/output loan-bearing slot
as invariant in its backing origins; reject rebinding it to an unrelated
origin. Ordinary changes *through* its loan are different.

## Closures

A [kernel launch](GPU.md#captured-values) takes the captured data at submission. A borrowed source can supply a value without sending its loan.

An arrow's environment is a value with one capture per required place.
Read use borrows, write use reborrows exclusively. Widen to a common parent
only if the body uses that parent too; disjoint fields need not borrow the
whole. Creation acquires loans; invocation obeys them. A frozen binding does
not itself mean a copied capture. A function returning `() => int32` whose
closure borrows its only input infers that input as the environment's
origin. For ambiguity use `origins<() => int32, a | b>` for the capture set.
The latent function signature's own result origins are separate.

```ts
function reader(pixel: Pixel): () => int32 {
    return () => pixel.red;
}

function snapshot(value: owned<int32>): () => int32 {
    return move(() => value);
}
```

The result of `reader` cannot be registered with an unrestricted retaining API. A
closure over an expiring local cannot be returned by borrowing it. To
transfer captures at creation write `move(() => value)`, as in `snapshot`.
This form of the intrinsic takes a literal arrow and gives it a value of its
own for each captured place, in first lexical occurrence order. Duplicate uses
of one place are one capture.

- A place whose type is copied implicitly is copied when the arrow is made, and
  stays usable: `move(() => pixel.red)` with an `int32`, and an object of a
  library that two callbacks use. It can be a `const`, or lie behind a loan.
  What the arrow does to its copy does not reach the place. So a place behind a
  loan that the arrow changes is `ARROW02`: `move(() => { this.count += 1; })`
  would count for nobody.
- Everything else is taken from its owner by the ordinary rules for partial
  moves. An arrow that uses only `pixel.name` takes this field out of `pixel`.
  `pixel` has to be a `let`, and the field has to be filled again, or it is
  `MOVE02`. An arrow that calls a method of `pixel` takes or copies it as a
  whole.

The bounds decide for an open type, also in an instance.
Capturing an owned view still carries its loans. A borrowed input that is not
copied implicitly cannot be turned into an owner. Make an explicit copy into a
local first if needed.
Capture mode never changes because an optimizer discovered an escape.
When a callback replaces an outer binding, its borrowed captures must
remain live through their last use in the outer scope. A moved snapshot
can survive the block that created it. Its own borrowed parts still obey
their individual lifetimes, including any use by cleanup.

A `once<F>` value owns one right to invoke a function of type `F`.
Consuming it to call or forward it uses ordinary move rules. A second call
is a use after move, even when the first call failed. A loan grants no
right to consume it. Dropping an uncalled value releases every owned
capture once. This makes zero calls legal. An explicitly finishable
capture is still forbidden because the owner may never invoke the function.

For a literal checked against an owned `once` callable, take the captures at
creation as for `move(arrow)`. On invocation they belong to the body. It
can leave them consumed and releases the remainder on each exit. Converting
an existing repeatable function to `once` consumes the function value and
preserves its environment and loans. It cannot extend a lifetime.

Ordinary function values are repeatable. Every invocation must leave captured state
initialized on success and on escaping failure. For example, after
moving a field out of an owned capture, restore it even if a later call
throws. A restoring `finally` can do this before the error escapes.
Calling a writing closure needs exclusive access to the
environment: a mutable local, fresh owner or `mut<() => R>` parameter.
A callable reached through a mutable result or a mutable loan field
also requires exclusive invocation. For `(flag ? a : b)()` check each
supplier under its own requirement. A reader in one arm does not
weaken the writer in the other arm or itself require mutable storage.
A shared function input or ordinary exported arrow type promises read-call
access; do not erase a stronger invocation requirement into it. Do not
transfer a capture out on invocation and leave it consumed. No explicit-completion payloads are allowed in a discardable closure.
An explicitly moved capture cannot avoid the loan checks by becoming a
member of an environment. A move *inside* the arrow body is an invocation
effect, never an instruction to run it early.
[Resources](RESOURCES.md) governs destruction of owned captures.

**Callable contract at a boundary.** Resolve the callable's environment
before treating its signature as a transferable value. A read-only capture
of the single `pixel` input in `reader` exports that dependency. `snapshot`
transfers the scalar into the closure; there is no borrowing input and no
carried loan. No origin on the returned arrow with zero eligible inputs
means an independent environment, never a free lifetime for a borrowed
local. Where the signature includes eligible borrowing inputs, use the
ordinary signature upper bound and keep it even if an implementation
currently ignores an input. A function needing an independent closure
can build it from an owned snapshot. Never infer independence just from
an empty parameter list on the returned arrow.

A function can store a function value, an interface value or a value of a
type parameter behind an input that it can change. It then keeps the value,
and the caller has to give one that holds no loan (`ORIGIN02` at the
argument).

An arrow parameter passed by read or `mut` is usable only during the call
unless an escaping result carries the corresponding dependency. An owned
callback transfers its environment, not unrestricted lifetime. A boundary
which can retain it without a scoped result requires a self-contained
environment and the relevant thread capabilities. A call contract describes
captured effects as well as explicit arguments. A callback that can run
while its backing input is exclusively lent elsewhere conflicts even when
the two expressions use different names.
