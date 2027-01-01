# 3. Loans and releases

[Part 1](01-output.md#selection-rules) governs selection. [Part 8](08-tests.md#safety-boundary) defines the safety boundary.

Which form a loan has in Rust, which rules this backend keeps for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| Owner | Responsibility |
| --- | --- |
| layout/loan and layout/origins | Native references, backing and the ties exposed in a signature. |
| emit/frame/bindings | One native home and the retained physical ends for each selected declaration. |
| emit/expressions/places and emit/values/arm | Saved projections, checked elements, fields, referents and matched payloads. |
| emit/statements/stores | The selected replacement and installation. |
| emit/cleanup | Entries, suffixes, explicit successor branches, guard changes and end work. |
| emit/releases/step and work | Native destruction of the selected type, including recursive groups. |
| printer/release | Rust syntax for typed destruction. |

## 2. The forms of a loan

Use the checked location and supports of the particular use. A direct native reference carries the exact interval and access right. A value whose owner can move across a wait needs stable storage or the supplied backing and saved selectors. An optional or conditional loan retains its own support, including the branch where it is absent.

## 3. Which form a loan gets

Use a short native reference when its last use is inside the call. For a lasting loan retain the actual contributing input or backing through cleanup. Address demand requires the original place, never an unrelated temporary. A read-only input that is itself borrowed can often be passed directly.

At an update observe before evaluating the right side and form the exclusive reborrow only at activation. Use the selected path and saved indices even after a later effect. For example,
    let old = p.x;
    let next = rhs()?;
    p.x = old + next;
    same(&p.x, &p.y);

A later input can write or fail. A local can have been overwritten before the call. Delay an observation only when granted. A retained input keeps a real supporting reference through the result, closure, cleanup or frame. A native temporary must not end sooner. Use `split_at_mut` on the checked cut or `get_disjoint_mut` for separately proved element positions, in the original argument order. A simultaneous swap needs only `swap`.

### The lifetimes of a struct and of a signature

A struct names the independent lifetimes of its fields. Start with a distinct
name for each loan and the names of each nested type. Give read loans a
common name only where shared proves the loans are used together through
the holder. This requires that no field can supply a loan used independently
of the other fields or be replaced with a loan of a different extent.
Every supporting place must remain available through the last use of
any sibling, including through calls and back edges. For example, if
`b` can change before the final read of `pair.left` in the backing test
`rule-40a-l14`, keep the loans of `a` and `b` separate. The absence of
an escaping result alone does not establish this property. Rust
must also be able to shorten every lifetime in the group. Public or unknown
uses, a loan taken out of the holder, and a lifetime fixed by an exclusive
reference or opaque representation keep their independent names. Never
join an address to a lifetime behind an exclusive reference. An owned
field can carry several such independent names into its enclosing struct.
When no such separation is needed, two fields read only through the same
holder can use a single name. Shared currently supplies no such proof, so the writer keeps separate names.

    struct Inspection<'a> { left: &'a str, right: &'a str }

For example, when a loan of the left field is returned separately, or the
stored type fixes its inner lifetime, keep the distinctions below.

    struct Pair<'a, 'b> { left: &'a str, right: &'b str }
    struct W<'a, 'b> { x: &'a mut H<'b> }
    struct Outer<'a, 'b> { w: W<'a, 'b>, n: i32 }
    struct V<'a, 'b, 'c> { w: &'a W<'b, 'c> }

With one name for both fields of `Pair`, a later change of what `right` refers to would wait for the last use of `left`. An exclusive reference fixes the lifetimes inside of what it refers to, so Rust does not shorten them. With one name in `W`, the owner of `x` would stay lent for as long as the loan inside of it lives, also after the end of the `W`. One name in `Outer` or in `V` would join again what `W` keeps apart: `&'s W<'a, 'b>` does not become `&'s W<'s, 's>`.

| Field | Names |
|---|---|
| a loan | one for the address, then the names of the type that it refers to |
| an owned value | the names of its type |

The names stand in the order of the fields. An optional field has the names of its payload. One name stands for everything in a class that contains itself, a packed class, a native type, an enum, a list or an array, the trait object of an interface and an environment. A loan for reading of a union or a slice is an enum of references, which has one name for the address and the content.

A signature names the lifetimes of its result and gives them to the inputs that lend to them. The result binding of shared says which input lends to which field, and which field of the input carries a loan. All that lends to one place has one name, and an input that lends to two places joins the two names. Where a whole value or a whole reference goes over, its names go over one by one:

    fn new<'a, 'b>(a: &'a str, b: &'b str) -> Pair<'a, 'b>
    fn new<'a, 'b>(x: &'a mut H<'b>) -> W<'a, 'b>
    fn read<'a, 'b, 'c>(w: &'a W<'b, 'c>) -> V<'a, 'b, 'c>
    fn base<'a, 'b>(row: &'a mut Row<'b>, trace: &Trace) -> &'a mut Row<'b>

A result that is a reference names its content apart from its address if it is exclusive, or if an exclusive reference or a native type fixes a lifetime inside of it. Another reference for reading keeps one name, because Rust shortens what is inside. Where the binding does not say the field, all names of the result are one.

In an input or local type, omit a whole list of inferred lifetime arguments.
Retain every position when any argument binds a name. Spell all inferred
positions as `'_` in a result or implementation header. Keep the full type in the manifest, where the variant table names its owner. Keep required
object lifetime bounds, permanent lifetimes and explicit reference
relationships. Use short lower-case names in order of first occurrence.
The number of distinct lifetimes follows from the required relationships,
without a fixed limit. A method whose result comes out of the content of its receiver names that lifetime at the implementation: `impl<'b> W<'_, 'b> { fn inner<'a>(&'a mut self) -> &'a mut H<'b> }`.

This holds for functions, methods, traits and function types. A trait object has one lifetime for its content, so a method of a trait whose result comes out of its receiver has one name for everything. The wrapper of a public entry names the same lifetimes as the function that it calls where it lends a reference, and one name otherwise.

For a direct call whose granted reference operands are distinct mutable elements of one fixed array, list or slice, group the checked constant ElementSteps on the same stable Rust place. The verifier already granted their exclusive use together. Do not derive disjointness for a saved subscript, a computed base, a raw address, a dynamic bound or a different storage root. An argument of this kind is not saved before the call, since selecting it has no effect. Introduce uninitialized argument bindings in a block around the call. Initialize the group with one get_disjoint_mut at the first reference argument, in argument order. Pass its elements at their original positions. A failed lookup contradicts the verified constant positions. Keep every other operand, error and release at its existing position. A direct read through a reference has no grouping as a complete expression. Keep parentheses where a field or other postfix operation needs the dereferenced place.

## 4. Loans that can be missing

Use `Option<&'a T>` for a nullable read, `&mut Option<T>` to change the whole optional place and `Option<&'a mut T>` for an optional change right to its payload. Test before projecting. Widen a borrowed union by matching its active arm and constructing the corresponding alternative with the original reference. Copying a reference does not clone its owner. A mutable loan is reborrowed under the parent interval.

    let mut p = head;
    while let Some(node) = p.as_mut() {
        node.value += 1;
        p = &mut node.next;
    }

## 5. Rules for loans

Shared supplies the rights. Rust independently checks that the chosen storage and borrows express them.

| Rule | Obligation | Owner |
|---|---|---|
| G1 | Only a granted place may be borrowed. Numeric casts never grant access. | emit/expressions/places and printer/access |
| G2 | A loan retains its contributing inputs and active parent rights. | layout/loan |
| G3 | A descendant access does not extend to its siblings. | emit/expressions/places |
| G4 | A reference lasts through its last use, including cleanup and any pending frame. | emit/routine and emit/suspension/resume |
| G5 | Match tags and check the selected range before accessing a payload. | emit/values/arm and emit/operations/list |
| G6 | A stored reference and a transferred owner have distinct duties. | emit/cleanup/entries |
| G7 | Moving a handle cannot invalidate a live selected place. | layout/loan and emit/frame/source |

Taking a raw address of a load can cancel the outer dereference only.
In printer/access.ts retain the access of the expression computing
the pointer, including a method receiver reached through a payload.
For a library subscript use the loan from the selected call. The subsequent TargetStep dereferences that result. Keep the grant through any following field, pointer conversion and last access. Never promote the receiver to an independent grant for a second call.

A native declaration has to enforce all external caller duties. No representation can manufacture a lifetime or authorize a conflicting reborrow.

## 6. Moves, stores and exchange

Use direct moves of whole values and fields when Rust tracks the remaining parts. An independently guarded end can take an Option at the checked action. Always clear precisely the consumed duty.

For `x=fresh()` freeze the evaluated destination and incoming value in checked order. Failure of fresh leaves the old value. At Replace read replaced. initial installation only installs. Occupied runs the indicated ends. Conditional samples the old flag. Install consumes the saved value once, including on a failed old end. Only then can a handler observe x. Do not store again on the completed edge.

    let next = fresh()?;
    let result = end(x.take().expect("occupied"));
    x = Some(next);
    result?;

Here the surrounding Result region is exactly the checked handler. An ordinary `x=next` suffices only if Rust drops the right old value at the right time with no observable change. For `replace(x,y)` use `std::mem::replace(&mut x,y)`. The displaced value belongs to the result. Do not end it as a replacement assignment.

For `try { x=move(y) } catch(e) { observe(x) }`, a failed old task close alone can reach observe.

    fn run(x: &mut Task<i32>, y: Task<i32>) {
        let result = x.close();
        *x = y;
        if result.is_err() { observe(x); }
    }

Here the handler ignores the error and observe itself has no error. Dropping the old empty shell cannot close anything. On both routes the sole Install precedes the handler or next operation. Do not use mem::replace to install early. Do not use a question mark before the install.

## 7. Releases

Use the [scope and transfer rules](writer.md#4-scope-and-transfer) in every routine. Facts.contents supplies owned field order, recursion groups, hook, visibility and failure. Facts.ends supplies the selected environment and visible work. Native destruction discharges only the physical work approved for it. Release a complete value by its selected hook followed by its owned fields in the supplied order, including residual field ends after a hook failure. No hook observes an incomplete object.

Keep a saved collection of handlers alive through its final invocation and release. An empty callable environment carries no occupant duty. A nonempty one follows the selected concrete destruction policy. Check mixed occupants and failing environment ends, including delivery through a public value.
A recursive group can include a block or copied handle through its type arguments. Ask the selection whether the
payload is empty at release before marking the group for Rust work. An empty block frees storage by ordinary drop.
A copied handle never visits its referent. Start physical recursive work at owning indirections
(boxed arms, lists and stored environments). Spread it to enclosing representations only by the selected
owned edges. Mere membership in a recursive group cannot make a wrapper visit a copied handle.
A cell consumed by the group yields its owned payload with `into_inner` before the next step. Preserve any independent work of the representation, such as an erased
callable, and the checked release of an element taken out of a block.

The selected region decides whether an end runs. An inactive condition skips all its changes. At an active end disarm before invocation. EndValue consumes the indicated location, EndRange detaches the range then ends it high to low, EndOffer takes only the unclaimed item, and ReleaseStorage completes physical destruction. An end without observable work and without a `Drop` of the type writes nothing. Rust frees such a value with its scope, and a statement about it would only prolong the loans that it holds. A hook never selects its own caller's continuation.
Both the hook and the log end can fail through cleanup.

A finalizer is written once, also where several ways enter it. Each event in it is recorded for every one of these ways. If each way goes on with the next text, nothing more is written. If the ways end different values or arrive at different places, one match on the way that is waiting selects between them:

    try { …; return; } finally { …; await tick(); }

The await follows CLOSE01 and preserves the binding of the pending value on each route.

    class Tx { id: int32; log: Log; name: string; @drop close(this: mut<this>): void { … } }

    impl Tx {
        pub fn release(mut self) -> Result<(), Failure> {
            let mut pending = None;
            if let Err(next) = Tx::close(&mut self) { pending = Some(next); }
            if let Err(next) = Log::release(self.log) { pending = Some(next); }
            finish(pending)
        }
    }

`name` is automatic, and Rust frees it at the end of the function, because `self` is a variable. For a union it is a `match` with a line for each arm that has something to release.

**What Rust checks.** A release takes the value, so a second release or a later use of the variable is an error of `cargo build` (E0382). A release that was forgotten is not an error for Rust. The tests find it by the order of releases that each program writes, and by the memory that Miri finds left.

**Exits.** Emit direct Rust control for paths with no intervening explicit work. Otherwise use the projected entry once with the pending reason and payload. A direct Result propagation normally uses `?`. A protected error must reach its selected handler even when only the end fails. The last escaping end failure replaces the older failure. Follow the residual departure for a displaced owner without ending any already consumed part again.
For an unfinished receiver with d absent, consider `if(c){this.a=f(); this.b=g()}else{this.b=g(); this.a=f()} check()`. If check fails both fields exist. Occupancy cannot choose their order. Use the supplied order flag and Select. The following Rust sketch assumes a direct error return after the last end. Each helper consumes its argument and replaces the saved error only on failure.

    let mut last = error;
    if b_newer {
        end_record(b, &mut last);
        end_record(a, &mut last);
    } else {
        end_record(a, &mut last);
        end_record(b, &mut last);
    }
    return Err(last);

When failure takes a different suffix follow the supplied Action.failure. Join shared remaining work once. Never skip a required installation.

The field order supplies the order. Leave d missing in `if(c) this.a=first(); this.b=second(); this.a=third(); check()`. Here a1 and a3 are the first and third values.

| Event | a occupied before the write | a absent before the write |
|---|---|---|
| third fails | No Replace. End b, a1. | No Replace. End b only. |
| third succeeds, ending a1 fails | Consume a1. Install a3 once on the residual failure departure. End b, a3. Skip check. | initial installation has no old end. |
| write succeeds, check fails | End a1 at Replace. Install a3. Later end b, a3. | Install a3. Later end a3, b. |
| write and check succeed | End a1 only. Keep both fields. | No end. Keep both fields. |

Keep supplied order flags across a replacement. No permutation table or Rust arrival counter is needed. For a constructor keep its receiver through returns, local catches and finalizers. Render escaping partial cleanup from the route. After the last field, escaping failure uses whole cleanup including the hook. Successful handoff assembles the result without another Complete.

A move before a shared finalizer can leave a slot initialized on only some resumed arms. Rust does not relate its discriminator to the earlier move. Keep storage for the affected places as for guarded ends. Consume them only on their checked arm.

For a partially filled structure use individual field bindings. Form the struct only once all fields have arrived. On the failure path use only installed fields and the supplied end order. A conditional fallible duty can use an Option. No reference may cover an unwritten field.

**A call without a normal successor** retains its checked error and release edges. Use [part 2, Divergence](02-values.md#2-the-form-of-each-type) for the impossible return. Divergence alone does not end a live owner.

A native panic is outside source failure. Use the panic policy of part 6. No panic is used for a normal absent value, failed check or fallible release.

## 8. Releases that fail

Protected saves an enclosing waiting or closing context until the supplied arrival. A caught failure can return to that context. A return, break or continue cannot leave the finalizer. An error or throwing call in the finalizer replaces the pending transfer and uses the displaced-payload end selected by shared. An await inside the finalizer suspends in the saved context and resumes there under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function. An ordinary end in a throwing function with PassOn uses `?`. Never use this shorthand for a local handler, mandatory replacement, close or explicit residual work.
The end of a value that can fail needs an explicit call. It does not require a storage wrapper. Use an ordinary Rust binding, a separate binding per unfinished field or an `Option<T>` for genuinely conditional ownership. Consume the old binding and install a replacement even when the old end failed. Keep only the last escaping failure and perform each required change at its event. Never implement this with raw storage, an uninitialized read, a dummy occupant, a panic in Drop or a stack of closures. For a suspension carry the same typed pending outcome and live values in part 5.

For Clear detach the live prefix before any end, keeping capacity. For a shrinking Resize detach only the suffix. End each detached value from last to first, replacing the saved failure only on a later failure. A handler observes the resulting length even after a failed end. Storage.End empties the selected slot before beginning the same work. No transferred value can also be released by the source.

### Native failures

The Rust target omits compiler sites from the runtime interface. The selected
events keep all source locations for compiler diagnostics. Neither a machine
instruction nor a native call adds its location to output code, even in a
safety comment. Keep the proof in that comment. A language failure carries
the original message and no location argument. Display only the message with
the error prefix unless native code supplied a location. Never print an empty
location line. User data and explicitly supplied native origins survive.
Checks and exits, including the first failing operation, do not change.


Follow [part 10](10-machine.md#2-selection-and-evidence) for the selected host conversion and claim. Preserve the failure object and its original site on rethrow. A native I/O error supplies its native category and optional code before formatting. The package constructs its own detail, including absence and embedded zeros, by ordinary calls. Reading the message neither reports nor acknowledges an offer. A replacement error has a distinct identity.

Keep literal reports static. An owned report keeps the place as text,
so a failure crossing a service boundary retains its original dynamic
location. Retain either the I/O cause or the restored kind and native
code. Absence, a signed number and a name are distinct. The two-word
failure holds the report and the per-throw offered flag as before.

For `failure.host`, return a failure built by `Failure::from_host`. Use the checked loan form of the code union.
Copy a number, retain a read of the name through the existing loan conversion and map absence to the unit variant.
Retain the message and the place once each. A damaged installation uses the platform binding like any other
nonreturning function. It has no private runtime role.

## 9. Deep structures

Use a loop that takes the next owned link before the current allocation ends. For branching or heterogeneous recursion, represent pending work by a closed enum for the recursive group. Store owners by value and schedule child jobs in reverse execution order. A range job owns its unvisited remainder and advances before each end. Keep failure handling in the same loop. Carry forward the last end failure and visit all remaining jobs.

    while let Some(mut node) = head {
        head = node.next.take();
    }

For one owned recursive field in a homogeneous group with only bitwise siblings, read the group and ownership edges from the shared contents. A boxed optional link to the same type becomes a loop replacing the current owner with the extracted block contents. A list of that same type uses a stack of owning iterators. Push the children after the hook. Take the next child from the back of the top iterator and pop exhausted iterators. Keep the iterator until its last child has ended. Never clone a link or enqueue an address. Keep the last recorded failure across all iterations. A type or recursive wrapper directly required by an erased closure or interface step still needs the corresponding adapter. Do not remove a required adapter.

One walk handles the fields, lists, union arms, interface values and captures of a recursive group. A hook is ordinary source code. An end reached inside it starts a nested walk and returns its outcome to that hook before the hook continues. Native stack use therefore depends on the number of nested hooks. For example, a settings object that removes and ends a child in its hook consumes a call frame at each level. A list linked only through fields stays in one walk.

Invoke hooks with the complete value present before separating children. Follow the checked order for release and any residual storage. Use a typed iterator for list and array suffixes. Never recurse through native Drop on a deep owner.

A step names its work stack and its executor only if its body uses them. The printer keeps the body until its end and then writes the
names, so no step has an unused input and no list of cases decides this beforehand.

A shared recursive group can include types joined only through type
parameters. Its Rust work stack has one calling convention. Use the
group and the selected release executor requirement together as its
identity. A job in the same group with the other convention ends through
its ordinary release entry. An executor-dependent end can call an
independent end this way. The converse would contradict the checked
executor requirement. Never add an executor to a plain entry to make
its stack type agree.

## 10. What the platform releases by itself

Rust releases a live local at scope exit. Struct fields drop in declaration order, locals in reverse declaration order. Neither rule establishes the required source order. Partial moves and native destruction are safe only for the initialized, unconsumed parts. Use native ends for automatic, unobserved pieces when the source interval and order allow them. For `let a=open(); let b=open(); a=open()` explicitly end old a at replacement, then b before new a on exit. An async frame may be destroyed only after the active route has consumed all observable duties.

The type selects the trait. Use Release for an infallible type and
TryRelease for a fallible one. The projected action selects the exit.
A shared body can require the fallible operation even when one application
has only a native leaf to end. The runtime supplies both operations for
unit, booleans, characters, numbers and String. They consume the value
normally, and the fallible form succeeds. These inline operations leave
no extra check for a plain leaf. There is no default for arbitrary types.
An explicit hook still has to supply its own implementation.
For a known empty optional callback, check success of TryRelease
without adding a failure edge. Otherwise use the supplied residual failure departure.
For a detached range the helper completes EndRemaining and returns its
last error. Match that result at Shorten before entering Completed.
Native destruction never invokes either trait implicitly.

A ByFlag on a plain whole slot does not itself require manual storage.
When neither the step nor the owning root needs Release work or finish,
retain the ordinary Rust binding. Rust already tracks whether it was
moved. Keep independent storage requirements for construction, saved
returns and resumed control. Supply only actual storage needs to shared
project. Its work and flag answers still decide every explicit action.
This rule grants no wholeEnd permission on a guarded action.

For an infallible class hook, Layout can select Rust Drop when the
class has no finish duty, recursive group or stored loan, cannot be
copied itself and owns only fields without release work. For every
non-Copy field the selected extraction facts must exclude a take
anywhere in the program and an unknown boundary. A take still counts
after refill. Replacement of a field without release work is a Rust
assignment and leaves no hole. An end that needs a consuming release
cannot be treated this way. The hook sees a complete receiver and no
field ever has to move out of a Drop type. Put the hook in Drop alone. The selected Release
entry consumes the owner by dropping it, including when called from
a collection or a replacement.

A generic Drop implementation must be able to call the selected hook for
every application allowed by the struct declaration. A method confined
to a particular receiver or requiring an extra element bound cannot
supply such a call. Select explicit release in the physical end plan for
that case before propagating the ordered end through enclosing storage.
The same release constraints govern a direct call and a call from cleanup.

Separate the hook that needs an implementation of Drop from the owners
Rust can already destroy by following their fields. A variant has only
its active payload. A record with one field requiring an end and no
hook preserves order under native field destruction. An array of at
most one element also has only one possible order. Longer arrays and
vectors can use native destruction for a direct recursive storage
descent without observable actions. Such an enclosing record needs no
implementation of Drop and its fields can still move. Propagate any
need for explicit destruction to containing owners using the shared
ownership graph. Multiple independently observable fields, a list of
such values, a recursive group, finish work or a release executor need
the ordered release path until that representation itself supplies
the same destruction.

For a recursive storage cycle with one child vector or boxed optional
of the owner itself and only trivial siblings, put the traversal in
Drop when no hook, executor, stored loan or finish action participates.
The child must stay in place until destruction. Respect extraction,
independent ends and unknown boundaries at its concrete field position.
Detach the children before dropping a visited node. Pop a vector from
the back and append the current children, or take the next optional
link. A nested Drop then sees empty storage, so call depth is bounded.
The child container and the node can both end on the stack. Retain the
consuming traversal for receivers with a hook that observes the original
children, and the group protocol for erased owners.

For each unconditional whole end use the attached whole-owner permission.
It can describe either the value or the storage of the complete binding.
Both follow the same declaration order. At a selected earlier point,
explicitly drop the live value if its representation already implements
its complete end. A range, an offer or a projected part cannot use this rule.
An ordinary binding may end automatically after saving the result when
all its exits match Rust scope exit, including the order relative to
other owners. Check each owner and the complete order together. A
guard, flag change, partial value, replacement, intervening effect or
different lifetime can require an explicit end. Preserve such an end
at its checked position. Never extend one permission to a different
occurrence. A moved binding has no second duty.

At a synchronous return or propagation, check the complete chain of
regions being left. In each ordered region match the selected whole
owners to a reverse subsequence of the declarations in its sequence,
then the parameters in reverse signature order. The active interval
must cover the exit. An initializer which has failed has no occupant.
A native Drop receiver remains in an ordinary named Rust binding even
when the destructor is its only use. A direct return evaluates the
result first. Rust then performs that chain on success and on failure.
Keep explicit entries across a handler or a finalizer and for guarded,
split, suspended or reordered storage.

## 11. Tests

| Proof | Group |
| --- | --- |
| Forbid unsafe output and inspect lifetimes, projections and native reference intervals. | structure |
| loans in locals, results, fields and unions (sections 2 to 6), closures made in a round of a loop, the order of releases on every way out, errors of releases | cases: `loans`, `closures`, `failure`, `unions` |
| the same cases in Miri with both models, and no block that is left | memory |
| a loan of a temporary that leaves its block, and a field that gets a value after its value was moved out | programs: `lent`, `holes` |
| owners of a library in a local, a list and a class, whose last use is before the end of their scope | command |
| a weak owner that sees the end of the last owner | programs: `weak` |
| 300,000 nested values reached through fields, lists, unions, interfaces and captures | memory |
| 1,000 nested Rc, Arc or Map owners | Let each library hook release its content by ordinary nested calls. Keep the step walk for fields, lists, unions, interfaces and captures. |
| a function with many owners: the size of the output grows linearly | output |

### Public result references

Give a direct synchronous result a lifetime tied to its actual contributing inputs, counting the receiver separately. Map Leaf to its result position, Common to the common path and Subtree to all affected descendants. Preserve carried paths and input depth. Elide lifetimes only where Rust infers the same relation. Use `Option<&'a T>` for a nullable read.

Declare borrowed fields with lifetimes. Fields with distinct supports have distinct names, see [the lifetimes of a struct](#the-lifetimes-of-a-struct-and-of-a-signature). Inside of a container all of them are one. A public caller can reborrow the view for mutation, without consuming its owner. Keep the incoming lifetime through every call that returns a projection. Test independent returns, two changes through one public view and exactly one end of a planned owner.

For an owned input or result with planned release, the Rust boundary
uses `tsonic_runtime::Owned<T>`. Store the value and its release function
together. A task or an asynchronous sequence keeps the executor from its own call and needs no other for its end, so it stands in
`Owned` too. Where the release itself needs an executor, for example because a hook starts a task, use
`tsonic_runtime::OwnedWith<T, E>`. It keeps a clone of the executor beside the value and allocates nothing.
The wrapper of the entry then takes the executor as its last input, also when the function itself does not:

    pub fn plain(a0: i32, a1: &Executor) -> OwnedWith<Holder, Executor> {
        let result = crate::main::plain(a0);
        OwnedWith::new(result, a1.clone())
    }

The task of a public async entry delivers such a value in the same owner, `Task<Owned<Holder>>` or
`Task<OwnedWith<Holder, Executor>>`. The conversion is a part of the future of the entry and allocates nothing of its own.
A task that stands inside a value already has its slot and its end. Its payload arrives plain, and the caller puts it into an
owner. The entry could change that only with a second slot and a second allocation.

A caller that takes the value out with `transfer` takes over its release. A task inside still ends itself when it is dropped.
The adapter validates the required caller context before transferring an input, even
for the first poll of an async entry. Until then the caller's wrapper
retains the obligation. A successful result receives the release policy
of its closed payload. Explicit release takes the value and reports its error. If a native client abandons an ordinary owner and its Drop fails, there is no observer for the error. Print that failure once to standard error and abort the process. Never look up an ambient executor. Generated code always takes the checked route.
A value with requiresFinish requires explicit consumption. There is no automatic finish on Drop. For `make(): Work` with an @finish method, emit `#[must_use = "Finish this value exactly once by passing it to a consuming operation."]` on the Rust struct when TypeContents.finish holds. This gives callers a diagnostic even through a re-export. Test an ignored result and a consuming call. Never make Rust memory safety depend on Drop running.
An empty wrapper has no remaining duty. Captures held by native code obey the same transfer and release rules.

## 12. Place and storage rows

[Rows 15–22](body-answers.md#bodies) specify the only inputs for declaration identity, backing and timing. Choose a home in binding order, including implicit inputs. Use Location.root and path with FieldPath, SavedIndex, ArmPath or Deref. Keep the saved index through a pause. Preserve the actual members of a shared field and the original activation even when Rust could re-evaluate the projection. The representation of a list is chosen from its declared public type and supplied Storage needs.

## 13. Departure and release rows

[Rows 31–37](body-answers.md#transfers-and-delivery) and [the transfer rules](writer.md#4-scope-and-transfer) cover all entry forms, changes, conditions, replacements and residual paths. A move into a pending return transfers the duty into the held payload. An error in a finalizer can replace it. A return, break or continue cannot leave the finalizer. An await suspends there under CLOSE01. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function. A yield in a protected body or handler remains supported. A close can interrupt the finalizer. Select the supplied context in each case, including when the same lexical statement occurs on both paths.

## 14. Rights and backing

Use.access chooses CopyValue, MoveValue, Lend or SelectOnly. Support identifies the selected part and its backing, rights, reborrow and last point. Shared facts.loans supports the native layout of a result. Use.save protects earlier observations. Preserve simultaneous or deferred activations at their own points. Never infer permission by seeing the same Rust base twice. A consuming native conversion remains a pending caller obligation until handoff.

### Recursive typed jobs and cells

If a stored consuming job can own another job of the same release group, its typed enum participates in the
group walk. Give its bound environments, including leaf captures, the same step convention. The step takes
the enum once. A bound variant transfers its environment to the existing work stack, which keeps its allocation
alive through the last child. A recursive supplier joins that walk. A plain or spent variant has no captured
work. Keep the executor, reverse capture order and failure precedence of the enclosing walk. A chain of jobs
must use bounded native stack even when discarded without invocation.

The sole owner of an UnsafeCell releases its payload through safe `into_inner`, preserving the selected Release,
TryRelease or executor-taking form. This grants no access through a shared reference and no thread capability.

### Nested fixed indices and conditional receiver ends

For nested fixed index paths group equal prefixes within the same grant.
At each level split distinct constant indices once in first-use order.
Descend within each group until the resulting references are the checked
operands. Preserve the original argument order.

Use the constructor's receiver and its selected storage facts. For conditional completion a guarded holder can retain the assembled value while unassembled parts keep separate duties. Activate the hook only on successful assembly. A partially initialized object never runs its hook.

## 15. Removing raw operations from ordinary output

Use the rights in §14 to choose a Rust place once, before emitting a
type, its producer or any of its users. Keep the same choice through
arguments, results, cleanup and suspension. The printer receives the
place and its access. It has no permission to recover a missing right
from a pointer type or to surround an expression with a safety block
because a descendant requires one.

The reference measurement is the installed library program
`contracts-threads-channel-queue-ts`, including every emitted Rust file.
Its 51 files have 34,368 lines. Count each opening `unsafe {` once, even
inside another expression. The table accounts for 1,384 openings and
[part 5 §17](05-tasks-and-threads.md#17-callable-and-concurrent-owners)
accounts for 468. These are counts to remove from the ordinary tree,
not allowances. Several uses can share one repaired producer. Resolve
a machine or native operation first, then a callable, release step or
direct call, then the remaining place operation. Count a selected arm
before a plain loan. Keep declaration counts separate.

| Current use | Blocks | Required representation |
| --- | ---: | --- |
| Immediate read or exclusive borrow | 511 | Use the exact referent, `&x.f` or `&mut x.f`. Reborrow an existing reference for the child interval. |
| Address saved for later projection | 29 | Keep the supporting loan or owner plus the selected path and saved operands from §3. Form the reference only at the granted activation. |
| Value read | 117 | Read a Copy field or test the current tag directly. An owned delivery moves the field. |
| Ordinary update | 66 | Assign through the selected mutable place. Keep old read, computation and activation distinct. |
| Explicit clone of a selected field | 7 | Borrow the field for the already selected clone. Preserve the call and its failure or end. |
| Pointer read consuming a place | 166 | Move a local or owned field. For a conditional duty use `Option::take` at the action, before calling the end. |
| Pointer write or installation | 34 | Initialize the binding or field once. A replacement uses §6, including the install on a failed old end. |
| Variant projection or widening | 92 | Match by value, `as_ref` or `as_mut`. Rebuild the selected variant with its reference or owner. A recursive arm owns a typed `Box`. |
| List to range | 3 | Borrow the selected slice with `as_slice` or `as_mut_slice`. Use the original checked bounds and split disjoint ranges once. |
| Fixed constant | 1 | Use a Rust constant or immutable static with the actual type's bounds. A lazily initialized value must satisfy the corresponding safe static contract. |
| Recursive end | 8 | Pass the owner to the typed walk in §9. Seven child actions and one value extraction need no pointer to the parent. |
| Other direct calls through raw signatures | 144 | Change the selected definition and all matching callers together. Carry the input lifetimes into borrowed results, iterators and held fields. |
| Storage read, edit, take, transfer | 70 + 55 + 23 + 21 | Use the storage contract below. Preserve the exact raw author's duty. |
| Cell access and inspect | 15 + 14 | Project exclusively or through a live guard where available. A bare shared cell supplies neither proof. |
| Zeroed foreign record | 2 | Construct the checked scalar fields of `timespec` and `pollfd` explicitly. Preserve their external layout. |
| Declared C entry | 6 | Apply the exact boundary decision independently to write, pwrite, clock_gettime, poll, read and pread. |

Of the 166 consuming reads, 142 are the release form
`(&raw const (*v)).read()`, 21 take a replaced destination and three
take other temporaries. When the slot itself is an owner, deliver it by
value. When an input is only a loan, pass the granted reference and end
the duty at the owner. Never move out of an ordinary reference. If a
conditionally occupied field needs a hole, let the physical owner carry
that state. Use separate construction locals while only some fields
exist. Join them at full initialization. A failing constructor releases
the initialized subset in checked order. Preserve the public layout of
external, packed and addressable storage. An internal occupancy flag
cannot change their size or stride.

An owner which moves while a contained loan remains live carries the
original backing and the saved selection. Borrow from that backing at
use. Do not move a box while a reference into it remains active in Rust.
Retain a live reference to external backing for a result which actually
escapes. A saved index alone cannot keep an input alive. For a recursive
end the work item owns its next alternative, iterator or still-needed
allocation. The selected end can report failure. Pop or advance before
calling it, continue the remaining walk and preserve the last failure.
No recursive drop of the unvisited tail may run on an error return.

### Where core must decide

[Part 10 §5](10-machine.md#5-storage-safety) describes exact primitives.
It does not grant a caller an extra unsafe operation. The 198 storage
and cell calls above are uses, not 198 new exceptions. Prefer a safe
move for a whole initialized owner, or a disjoint slice operation where
it preserves all slot states. Preserve the required single bulk move
and the empty-slot representation. Under the specified representation
Rust's safe surface cannot turn an arbitrary `MaybeUninit<T>` into a
live `T`, read or edit an unproved live slot, or derive an exclusive
reference from `&UnsafeCell<T>`. A bounds check proves none of these.
A public safe function accepting only a block and an integer, or just
a shared cell, would lose the proof.

For each case without a safe expression, send core the operation, the
checked selection and source site, who supplies initialization or
exclusion, and the exact instruction and lifetime needed. Distinguish
the seven Read, Edit, Take, Transfer, Slide, Access and Inspect sites.
Slide has zero uses in this sample. Check the exact part 10 site and
the authority to invoke it separately. If a required proof cannot be
carried to the isolated operation, request a decision on that specific
boundary before emitting it. Do not turn an unsafe precondition into
a safe wrapper with unchecked public inputs. The same rule applies to
an address with externally fixed identity or layout, and to a reference
that must escape an owner which can move. Supply a minimal Rust example
and the rejected safe construction. A borrow error by itself grants
no exception. A source program keeps its original rights.

For an authorized address or foreign invocation select only the
approved instruction. Evaluate and validate all operands in the safe
caller in their original order. Keep the isolated sibling in
[part 8](08-tests.md#safety-boundary) specific to that checked entry.
No declaration authorizes other calls with a similar name. Keep the
guard or allocation alive until the last use. Return a checked result
or failure before any later action. Do not promote a native library
implementation to a user-authored call by changing its declaration.
