# 3. Loans and releases

[Part 1](01-output.md#selection-rules) governs selection. [Part 8](08-tests.md#safety-boundary) defines the safety boundary.

Which form a loan has in Rust, which rules this backend keeps for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan` | native representation of the delivered loan, support and access | deciding legality |
| `emit/slots/space` | Rust drop guards and retained releases | the order of releases, which is in `Program` |
| `emit/operations/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/values/place` | field, element, common field, arm and referent expressions | projecting through a method twice |
| the checked program control and the writer interface projection | starts, flags, work, ends and destinations | native layout |
| `emit/frame/source` | ordered uses, last uses, saved indices and supports | deriving lifetime from spelling |
| `emit/releases/ending` | ordered actions, outcome branches and labels | selecting a language destination |
| `emit/releases/release` | action work including the selected element end | inferring omitted ends |
| `emit/releases/flags` | native representation of ordered changes | adding language changes |
| `emit/releases/step` | direct and iterative release of ordered parts | following a borrowed edge |
| `runtime/storage/place` | safe projections. Conditional duties use ordinary typed bindings in the generated scope | |

## 2. The forms of a loan

A slot that only denotes a fixed place needs no native binding. Use the place itself. Use `&T` for a shared observation, `&mut T` for an exclusive one, a by-value immutable scalar when the observation is complete, and a saved selector tied to the supporting owner for a delayed projection. A path hold grants stability only.

## 3. Which form a loan gets

Read the ordered uses of each operation and action, its supporting rights and their end. Respect the original and placement grants independently. An immediate fixed field update reads its old value before the right side. A synchronous argument ending at the call borrows only that field. Do not borrow the owner beside an outstanding sibling. Use the exact recorded place, including any saved receiver, checked subscript and selected arm.

Omit an address binding only when it denotes a fixed Rust place at every use. Start at an existing owned binding or the referent of an unchanged input. Follow plain fields. Do not replay a conversion, subscript, check, arm selection or projection through a changing holder. Check the actual representation of the closed instance. A manual slot, a capture and unfinished construction require their own projection.

* For a loan awaiting an update, use `Fillers.waits`. Check ordered uses including actions. After filling the temporary only accesses to its referent through one TargetStep may share that place. Keep the read and write separate across a failing or suspending right side. For text keep the checked prefix, extension and swap at Replace only under `canGive`. Follow Install even after a failed old end where required.
* A final ElementStep on this stable base may use the already saved index across an update. Require the matching checked Bound, a single filled temporary position or unchanged input, and no acknowledgement. Keep the original position binding and check. Use that same binding for the old read and for the later store without retaining an exclusive Rust reference during the right side. Never substitute the computation of the subscript. For an immediately delivered local loan to this element, take the reference at the checked Borrow and keep it through delivery. This rule does not combine separate fixed-element loans.
* At an argument use the permitted suffix in [part 4](04-functions.md#4-order-of-reading). A shared `original` answer may give one implicit Copy followed by one forwarding Borrow, with no intervening physical end. Require the placement at each nested use. Omit the two address bindings together for a synchronous call with no retention of this right. Use the requested reference to the exact field. Preserve explicit copies and conversions. Preserve the saved operand whenever its evaluation or lifetime cannot move.

* For a synchronous local loan with one source use `Fillers.lent`. Keep the temporary and the local as references of their own access modes. Select the exact plain field path from an ordinary owner or the referent of an unchanged reference input. The selected field can be the whole place. A mutable reservation becomes a reference here only on direct delivery to the local. Do not advance the activation of a delayed argument. Keep the whole owner available for access after the last use of the loan. Two sibling loans name their fields independently.
* A further immediate update through such a local uses its referent directly under the same ordered-use rule as an input. Keep the parent loan in place. A manual slot, captured storage, suspended call or input that supports a returned loan uses its own storage and lifetime rule.

    let old = p.x;
    let next = rhs()?;
    p.x = old.wrapping_add(next);
    same(&p.x, &p.y);

A later input can write or fail. A local can have been overwritten before the call. Delay an observation only when granted. A retained input keeps a real supporting reference through the result, closure, cleanup or frame. A native temporary must not end sooner. Use `split_at_mut` on the checked cut or `get_disjoint_mut` for separately proved element positions, in the original argument order. A simultaneous swap needs only `swap`.

For a direct call whose granted reference operands are distinct mutable elements of one fixed array, group the checked constant ElementSteps on the same stable Rust place. The verifier already granted their exclusive use together. Do not derive disjointness for a saved subscript, a computed base, a raw address, a dynamic bound or a different storage root. Introduce uninitialized argument bindings in a block around the call. Initialize the group with one get_disjoint_mut at the first reference argument, in argument order. Pass its elements at their original positions. A failed lookup contradicts the verified constant positions. Keep every other operand, error and release at its existing position. A direct read through a reference has no grouping as a complete expression. Keep parentheses where a field or other postfix operation needs the dereferenced place.

## 4. Loans that can be missing

Use `Option<&'a T>` for a nullable read, `&mut Option<T>` to change the whole optional place and `Option<&'a mut T>` for an optional change right to its payload. Test before projecting. Widen a borrowed union by matching its active arm and constructing the corresponding alternative with the original reference. Copying a reference does not clone its owner. A mutable loan is reborrowed under the parent interval.

    let mut p = head;
    while let Some(node) = p.as_mut() {
        node.value = node.value.wrapping_add(1);
        p = &mut node.next;
    }
## 5. Rules for loans

Shared supplies the rights. Rust independently checks that the chosen storage and borrows express them.

| Rule | Obligation | Owner |
|---|---|---|
| G1 | Only a granted place may be borrowed. Numeric casts never grant access. | emit/values/place and printer/access |
| G2 | A loan retains its contributing inputs and active parent rights. | layout/loan |
| G3 | A descendant access does not extend to its siblings. | emit/values/place |
| G4 | A reference lasts through its last use, including cleanup and any pending frame. | emit/routine and emit/control/suspend |
| G5 | Match tags and check the selected range before accessing a payload. | emit/values/arm and emit/operations/list |
| G6 | A stored reference and a transferred owner have distinct duties. | emit/releases/ending |
| G7 | Moving a handle cannot invalidate a live selected place. | layout/loan and emit/frame/source |

Taking a raw address of a load can cancel the outer dereference only.
In printer/access.ts retain the access of the expression computing
the pointer, including a method receiver reached through a payload.
For a library subscript use the loan from the selected call. The subsequent TargetStep dereferences that result. Keep the grant through any following field, pointer conversion and last access. Never promote the receiver to an independent grant for a second call.

A native declaration has to enforce all external caller duties. No representation can manufacture a lifetime or authorize a conflicting reborrow.
## 6. Moves, stores and exchange

Use direct moves of whole values and fields when Rust tracks the remaining parts. An independently guarded end can take an Option at the checked action. Always clear precisely the consumed duty.

For `x=fresh()` freeze the evaluated destination and incoming value in checked order. Failure of fresh leaves the old value. At Replace read replaced. FirstStore only installs. Occupied runs the indicated ends. Conditional samples the old flag. Install consumes the saved value once, including on a failed old end. Only then can a handler observe x. Do not store again on the completed edge.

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

In src/emit/routine.ts give project the same complete Selection used
for the routine signature, the body identity and the retained Rust
storage. A list of bodies alone lacks the selected environment and
end facts. For example, if all suppliers of a stored handler have no
captures, clearing the last saved array of handlers can have a total
end. Keep any remaining physical destruction and flag changes. Only
emit an error route for an action that the projection says can fail.
Do not infer this from the signature. An end can still fail within a
local catch in a total function.

Check a saved collection of shared handlers in test/output/endings.test.mjs.
A closed set of empty suppliers permits a total enclosing function.
With an environment owing a failing end, keep the failure path and the
fallible signature. Also build and run the installed js:abort example.

Use `cleanup(type)` from the checked program. NoEnd has no release action. Native claims such as Text handles still drop once. Storage has plain=true. Free the allocation without language cleanup. Cleanup has plain=false. Invoke its optional hook with `&mut self` and render parts in the given order. FieldPart projects a field, ArmPart matches the actual arm, ElementsPart walks the owned storage backwards, PayloadPart enters the held value. Dispatch erased cleanups through their owner. Never reverse an already ordered plan.

A recursive group can include a block or copied handle through its type arguments. Ask the selection whether the
payload is empty at release before marking the group for Rust work. An empty block frees storage by ordinary drop.
A copied handle never visits its referent. Preserve any independent work of the representation, such as an erased
callable, and the checked release of an element taken out of a block.

At RunEnd, Always takes unconditionally. ByFlag samples its named bit. IfReady takes the Yield item directly from `Frame.ready` as in part 5. Use the slot or place `end` proof for a function's release only. None retains the full effect. Some with no closure has no environment. Some with a closure uses that nonthrowing environment end. For a hook consult its verified body effect, including release failure.

Use FunctionEnd only for its occupant. Use the action guard and LiveParts for occupancy, Frame.live for suspension and replaced(start) at a write. Close the producer once. Its own state selects the unopened inputs or the closed route.
For R11 use the selected end fact on the place before requesting native storage
in `emit/slots/space`. A named function or empty arrow with a proved
absent environment requires no release of that occupant. Do not create
manual storage just for such an end on a guarded move or a resumed
route. A real environment, manual field, held result and construction
state keep their own storage obligations, including on replacement.
Use the shared projection to decide work and live flags. Check mixed
occupants in `test/output/deliveries.test.mjs`.

Request the writer interface `project(body,retained)` with native needs for types, places, remaining sets and actions, including containers and undelivered results. Use its work, changes, flags, regions and cases. Initialize retained flags on entry. Keep every required clear, transfer and destination even with no work.

`EndRemaining` uses Whole with the supplied cleanup, Fields in reverse acquisition or declaration order as given, Range with the detached interval, or Unclaimed with the saved unpack partition. Use a decreasing native index for DescendingIndex. Advance before invoking an end. For `Lose` dispose a still-held owner, end the borrow for a view or emit nothing for Void.

Both the hook and the log end can fail through cleanup.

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

**Exits.** Use direct Rust blocks when the checked paths agree with them. The failed call and successful return share one end of tx.

    export function save(items: int32[]): int32 {
        const tx = new Tx(1);
        const count = write(tx, items);
        return count;
    }

    pub fn save(items: &Vec<i32>) -> Result<i32, Failure> {
        let mut tx = Tx::new(1);
        let pending = write(&mut tx, items);
        Tx::release(tx)?;
        pending
    }

Use `?` only for a complete direct propagation, including the equivalent ends of every live owner. Inputs prepared before a later failing argument remain in their checked locations until transfer. For `use(new P(),fail())` the failed second argument leaves P with its caller. Match the failure and end P before the next effect.

Read changes in their supplied order at a start or action. Sample every guard from the state on entry before the first mutation. Branch on that snapshot. Clear a consumed duty before a potentially failing end. An Option presence bit may implement a flag only if its entire history agrees. Do not keep a second mutable bit for the same fact.

    let was_live = slot.is_some();
    if was_live {
        let v = slot.take().expect("present");
        run_end(v)?;
    }

Here the successful call and the immediate error route both leave the slot empty. A false guard skips the action and its changes. An action with no Rust work still applies its checked changes when enabled. A Select enters one arm. Success joins the common suffix once. An arm failure takes its own suffix including the required shared work. Flags outside their declared scope cannot be consulted.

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

For different suffixes emit each supplied FailedEnd. A failed first end leaves no copy of the first field for Drop. A conditional replacement takes the presence decision before detaching the old owner. Preserve the supplied order changes even on the failure path through Install. Never derive a rank from the physical store.

The field order, supplies the order. Leave d missing in `if(c) this.a=first(); this.b=second(); this.a=third(); check()`. Here a1 and a3 are the first and third values.

| Event | a occupied before the write | a absent before the write |
|---|---|---|
| third fails | No Replace. End b, a1. | No Replace. End b only. |
| third succeeds, ending a1 fails | Consume a1. Install a3 once on FailedEnd. End b, a3. Skip check. | FirstStore has no old end. |
| write succeeds, check fails | End a1 at Replace. Install a3. Later end b, a3. | Install a3. Later end a3, b. |
| write and check succeed | End a1 only. Keep both fields. | No end. Keep both fields. |

Keep supplied order flags across a replacement. No permutation table or Rust arrival counter is needed. For a constructor keep its receiver through returns, local catches and finalizers. Render escaping partial cleanup from the route. After the last field, escaping failure uses whole cleanup including the hook. Successful handoff assembles the result without another Complete.

A move before a shared finalizer can leave a slot initialized on only some resumed arms. Rust does not relate its discriminator to the earlier move. Keep storage for the affected places as for guarded ends. Consume them only on their checked arm.

For a partially filled structure use individual field bindings. Form the struct only once all fields have arrived. On the failure path use only installed fields and the supplied end order. A conditional fallible duty can use an Option. No reference may cover an unwritten field.

**A call without a normal successor** retains its checked error and release edges. Use [part 2, Divergence](02-values.md#2-the-form-of-each-type) for the impossible return. Divergence alone does not end a live owner.

A native panic is outside source failure. Use the panic policy of part 6. No panic is used for a normal absent value, failed check or fallible release.

## 8. Releases that fail

A protected block saves the route and possible error before entering
its finalizer. A single continuation can leave either or both values
unused. Give those two compiler temporaries leading underscores. Retain
the checked dispatch and read the error only on the raising arms.

For each action retain the old waiting and closing context until the selected arrival. A false guard follows success without executing the end. On actual error, save the new error in place of the old and follow this action's failure answer. Never append the original suffix after the supplied failure route. Respect Install and Lose on either path. A missing required failure route stops emission.

Use the [shared projection](../../../shared/design/hld/bodies.md#5-one-cleanup-per-scope) once per scope. A failed input, body return and fallthrough with the same live work all enter that work. A block yielding `Result` is enough for one normal destination and one error destination. For distinct continuations keep only the discriminant and live typed payload that differ. A shorter live prefix enters at its supplied action. Use structured guards for paths with different occupancy. Branch on the supplied order where selection is required. Share identical successors without joining distinct changes or contexts.

The end of a value that can fail needs an explicit call. It does not require a storage wrapper. Use an ordinary Rust binding, a separate binding per unfinished field or an `Option<T>` for genuinely conditional ownership. Consume the old binding and install a replacement even when the old end failed. Keep only the last escaping failure and perform each required change at its event. Never implement this with raw storage, an uninitialized read, a dummy occupant, a panic in Drop or a stack of closures. For a suspension carry the same typed pending outcome and live values in part 5.

For Clear detach the live prefix before any end, keeping capacity. For a shrinking Resize detach only the suffix. End each detached value from last to first, replacing the saved failure only on a later failure. A handler observes the resulting length even after a failed end. Storage.End empties the selected slot before beginning the same work. No transferred value can also be released by the source.

### Native failures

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

Invoke hooks with the complete value present before separating children. Follow the checked order for release and any residual storage. Use a typed iterator for list and array suffixes. Never recurse through native Drop on a deep owner.
## 10. What the platform releases by itself

Rust releases a live local at scope exit. Struct fields drop in declaration order, locals in reverse declaration order. Neither rule establishes the required source order. Partial moves and native destruction are safe only for the initialized, unconsumed parts. Use native ends for automatic, unobserved pieces when the source interval and order allow them. For `let a=open(); let b=open(); a=open()` explicitly end old a at replacement, then b before new a on exit. An async frame may be destroyed only after the active route has consumed all observable duties.

The type selects the trait. Use Release for an infallible type and
TryRelease for a fallible one. The projected action selects the exit.
For a known empty optional callback, check success of TryRelease
without adding a failure edge. Otherwise use the supplied FailedEnd.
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
copied itself and all its fields are bitwise copies with no end work.
Such a hook sees a complete receiver and no field ever has to move
out of a Drop type. Put the hook in Drop alone. The selected Release
entry consumes the owner by dropping it, including when called from
a collection or a replacement.

For each unconditional whole end use the attached whole-owner permission.
An ordinary binding may end automatically after saving the result when
all its exits match Rust scope exit, including the order relative to
other owners. Check each owner and the complete order together. A
guard, flag change, partial value, replacement, intervening effect or
different lifetime can require an explicit end. Preserve such an end
at its checked position. Never extend one permission to a different
occurrence. A moved binding has no second duty.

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

Declare borrowed fields with lifetimes. Use `View<'a,'b>` for independently available fields with distinct supports, including inside containers. A public caller can reborrow the view for mutation, without consuming its owner. Keep the incoming lifetime through every call that returns a projection. Test independent returns, two changes through one public view and exactly one end of a planned owner.

For an owned input or result with planned release, the Rust boundary
uses `tsonic_runtime::Owned<T>`. Store the value and its release function
together. The adapter validates the required caller context before transferring an input, even
for the first poll of an async entry. Until then the caller's wrapper
retains the obligation. A successful result receives the release policy
of its closed payload. Explicit release takes the value and reports its error. If a native client abandons an ordinary owner and its Drop fails, there is no observer for the error. Print that failure once to standard error and abort the process. Never look up an ambient executor. Generated code always takes the checked route.
A value with requiresFinish requires explicit consumption. There is no automatic finish on Drop. For `make(): Work` with an @finish method, emit `#[must_use = "Finish this value exactly once by passing it to a consuming operation."]` on the Rust struct when TypeContents.finish holds. This gives callers a diagnostic even through a re-export. Test an ignored result and a consuming call. Never make Rust memory safety depend on Drop running.
An empty wrapper has no remaining duty. Captures held by native code obey the same transfer and release rules.

## 12. Place and storage rows

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `PlaceRoot.SlotId` | `x` | Slot, type and scope | `let v = x` |
| `PlaceRoot.ModuleConstantId` | `return table[0]` | Module constant identity | `&TABLE` |
| `FieldStep` | `p.x` | Layout position | `p.x` |
| `SharedStep` | `v.name` | Position for each possible arm | `match a { V::A(t)=>t.x, V::B(t)=>t.x }` |
| `ElementStep` | `xs[i]` | Saved index and matching bound or admitted projection | `xs[i as usize] after the bound` |
| `ArmStep` | `if (is<A>(v)) see(v)` | Active alternative | `if let Some(v) = x { use_x(v) }` |
| `TargetStep` | `n += 1` | Referent of n passed for change | `*p` |
| `Operand.PlaceId` | `x + y` | Observe when operation runs | `a.x` |
| `Operand.ConstantId` | `x + 1` | Read constant | `2i32` |
| `Taken.SlotId` | `f(move(x))` | Prepared input transfers once | `let item = v` |
| `Taken.ConstantId` | `f(1)` | Constant delivery | `2i32` |
| `InputSlot` | `function f(x: X) {}` | Position including receiver | `fn f(x:i32) {}` |
| `CaptureSlot` | `() => x` | Environment position | `env.x` |
| `localSlot` | `let x = a` | Writable name or handler | `let mut x = 0` |
| `constantSlot` | `const x = a` | Single initialization per entry | `let x = 1` |
| `temporarySlot` | `f(g())` | Prepared value or loan | `let arg = f()` |
| `loopSlot` | `for (const x of xs) use(x)` | Progress or source | `let mut iter = xs.iter()` |
| `resultSlot` | `return x` | Prepared transfer or constructor receiver | `return x` |
| `Own` | `x: owned<X>` | Owner and remaining duties | `let next = v` |
| `Read` | `x: borrow<X>` | Shared observation | `&v` |
| `Change` | `x: mut<X>` | Exclusive change | `&mut v` |
| `Constant lifetime` | `return null` | Constant or absent backing | `&TABLE or None` |
| `Path hold` | `xs[i] += f()` | Pin to Unpin, no access granted | `let i = index()` |
| `Single observation` | `if (is<A>(v)) f()` | Use order and original permission | `a.field0` |
| `Call only` | `see(p.x)` | Input rule, until and no retention | `f(&a.x)` |
| `Local or reborrow` | `const y: borrow<X> = p.x` | Support chain, through and parent | `let x = &mut p.x` |
| `Round` | `for (const x of xs) see(x)` | Progress, body scope and continue | `for x in &xs { f(x) }` |
| `Two disjoint ranges` | `const [a, b] = s.split(i)` | Split results and separate support | `xs.split_at_mut(i)` |
| `Through result` | `return p.x` | ResultBinding, receiver or input and carried path | `fn id(x:&T)->&T { x }` |
| `Through aggregate` | `const v = { item: p }` | Field mode and TypeContents | `View { x: &a }` |
| `Through closure` | `const f = () => p.x` | Capture.source, value, use and content | `\|\| f(&x)` |
| `Through interface` | `readAsInterface(p)` | Delivery, view, owned and incoming edges | `&shape as &dyn Shape` |
| `Through callback or provider` | `subscribe(f)` | retained, calls.later and calls.overlapping | `visit(&x)` |
| `Through suspension` | `use(x, await next())` | frame, live supports, indices and stableAddress | `child.await with saved supports` |
| `Through cleanup` | `try { f() } finally { use(x) }` | Action uses, waiting and closing | `release(view)` |
| `Thread or device` | `launch(kernel)` | sendable, shareable, transfer, device plan | `no Rust for launch(kernel)` |
| `Local storage` | `const f = () => n` | inside permission and repetition | `let f = \|\| n` |
| `Escaping storage` | `return () => n` | No inside proof, retain captures | `move \|\| n with owned captures. Box only for retained dynamic shape.` |
| `Frame storage` | `await work()` | Frame containment, maker and recursion group | `core::pin::pin!(future)` |
| `Stable storage` | `use(xs[i], await f())` | LivePlace.stableAddress and held paths | `let i = pos` |
| `Captured owner` | `() => move(x)` | Capture value mode Own | `move \|\| consume(x)` |
| `Captured read` | `() => see(x)` | Capture value mode Read | `\|\| read(&x)` |
| `Captured change` | `() => bump(x)` | Capture value mode Change | `\|\| edit(&mut x)` |
| `Capture without environment` | `const f = twice` | Known target and FunctionEnd | `fn twice(x:i32)->i32 { x.wrapping_add(x) }` |
| `Storage needs` | `bump(p.x)` | LoanFlow nodes, same, crosses, replaced, changed, compared, owned and outside | `&a.x` |
| `Last use` | `see(p)` | LoanSources.of, lastUses and lastOperations | `End the right at last use. Explicit drop(guard) for an observable unlock.` |

## 13. Departure and release rows

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `EnterBody` | `function f(): void {}` | Root entry | `fn f() {}` |
| `Edge` | `f()` | Operation and way | `match step() { Ok(v)=>v, Err(e)=>return Err(e) }` |
| `Empty` | `if (b) {}` | Empty block identity | `{}` |
| `Replace` | `x = y` | Held incoming value and old parts | `slot = next` |
| `Shorten` | `xs.clear()` | Detached range | `tail.rev()` |
| `Suspend` | `await t` | Actual pause and frame | `t.wait().await` |
| `FailedEnd` | `xs.clear()` | Suffix after consumed duty | `Err(e) => finish_error(e)` |
| `completed` | `f()` | Normal edge | `Ok(v) => v` |
| `failed` | `throwingCall()` | Operation error | `Err(e) => return Err(e)` |
| `closed` | `yield x` | Immediate close | `Closed(c) => return Closed(c)` |
| `left` | `break` | Transfer | `return v` |
| `yes` | `if (b) f()` | True block | `if cond { yes() }` |
| `no` | `if (b) f(); else g()` | False block | `else { no() }` |
| `ended` | `for (const v of xs) f(v)` | Exhaustion block | `None => break` |
| `Normal` | `f()` | Ordinary reason | `{}` |
| `Returning` | `return x` | Saved transfer | `Hold the returning value through outstanding ends` |
| `Raising` | `throw e` | Error slot | `return Err(e)` |
| `Breaking` | `break` | Leave loop | `Leave the designated loop` |
| `Continuing` | `continue` | Enter step | `Enter step or continue a step-free loop` |
| `ClosingBody` | `await t` | Closing with optional error | `return Closed(end)` |
| `Result.Void` | `return` | No occupant | `return ()` |
| `Result.Value` | `return x` | Slot, type and mode | `return result` |
| `Possible` | `f()` | Route and first action | `drop(x)` |
| `Impossible` | `if (false) f()` | Proof id | `no code for this start` |
| `Unreachable` | `if (false) f()` | No entry | `no arm for an unreachable start` |
| `ExcludedArm` | `if (x !== null) see(x)` | Branch proof | `no branch for excluded arm` |
| `ResolvedEffect` | `infallible()` | Excluded error | `f() without error branch` |
| `ProvedCheck` | `a[0]` | Admitted bound when a check exists | `xs[i] with no separate Bound call` |
| `NoSuchOutcome` | `!ok` | Inapplicable outcome | `no branch for absent outcome` |
| `First` | `{ f() }` | Block entry | `fall through to first()` |
| `Next` | `f(); g()` | Next operation | `fall through to next()` |
| `Completed` | `if (ok) f()` | Enclosing completion | `{}` |
| `LoopBody` | `while (ok) f()` | Start round | `fall through to body()` |
| `LoopStep` | `continue` | Run step | `Fall through or break to the real step` |
| `AfterLoop` | `break` | Loop completion | `break with a label only for an outer loop` |
| `Handler` | `catch (e) { g(e) }` | Bind error | `Err(e) => recover(e)` |
| `Finalizer` | `finally { close() }` | Save Waiting | `finish()` |
| `Paused` | `await t` | Contextual frame | `no extra jump at await` |
| `ResumeWaiting` | `finally { f() }` | Restore saved route | `Resume the saved route with its work` |
| `Caller` | `return x` | Deliver result | `return x` |
| `CallerError` | `throw e` | Deliver error | `return Err(e)` |
| `Closer` | `yield x` | Close with optional failure | `return Closed(end)` |
| `Stop` | `stop()` | Terminal destination | `unreachable!()` |
| `RunEnd` | `{ const t = open() }` | Release place, type, guard and plain | `Call the selected end, then follow its FailedEnd on error` |
| `Select` | `if (b) take(move(x))` | Select path, then suffix | `if live { drop(x) }` |
| `Install` | `x = move(y)` | Install once even after old end fails | `slot = next` |
| `EndRemaining` | `xs.clear()` | Advance cursor before each end | `End a detached suffix in reverse, advance before each end` |
| `Lose` | `try { return x } finally { throw e }` | Dispose displaced result or relinquish loan | `Release a displaced pending result or relinquish its loan` |
| `Always` | `{ const x = open() }` | Unconditional duty | `drop(x)` |
| `ByFlag` | `if (ok) consume(move(x))` | Test occupancy bit | `if flag { drop(x) }` |
| `IfReady` | `yield item` | Unclaimed offer at close | `if let Some(v)=slot.take(){ drop(v) }` |
| `FirstStore` | `let x = f()` | No old occupant | `Initialize once, no old end` |
| `Occupied` | `x = f()` | Old parts | `End occupied parts and install as prescribed` |
| `Replacement.Conditional` | `if (b) consume(move(x)); x = f()` | Flag selects replacement | `Use the indicated presence bit before ending the old occupant` |
| `Whole` | `x = move(y)` | Remaining whole storage | `drop(owner)` |
| `Range` | `xs.resize(0, v)` | Detached interval | `xs[start..end].iter().rev()` |
| `ReverseDeclaration` | `{ const p = makePair() }` | Complete fields, last first | `drop(last)` |
| `DescendingIndex` | `xs.clear()` | Elements, last first | `items.into_iter().rev()` |
| `NoEnd` | `const n = 1` | No release | `()` |
| `Storage` | `let xs: int32[] = []` | Storage only | `drop(xs)` |
| `Cleanup` | `const x = open()` | Hook then remaining parts | `x.try_release()` |
| `FieldPart` | `p.x` | Owned field | `End x.field at its scheduled action` |
| `ArmPart` | `x: A \| B` | Active payload | `if let Some(v)=x { drop(v) }` |
| `ElementsPart` | `xs: X[]` | Live elements | `xs.into_iter().rev()` |
| `PayloadPart` | full interior cell | selected cleanup of its contained value | Consume the enclosed element once. |
| `Partial construction` | `new X(f())` | Reverse acquisition before completion | `let x = first()` |
| `FlagChange at Start` | `x = v` | Guarded update at departure | `live = true` |
| `FlagChange at Action` | `xs.clear()` | Ordered action change, unless flag | `live = false` |
| `FrameSignal.Value` | `await t` | Successful delivery | `Delivered(v)` |
| `FrameSignal.Error` | `await t` | Error delivery | `Failed(e)` |
| `FrameSignal.Request` | `yield x` | Next request | `items.start().await` |
| `FrameSignal.Exhausted` | `for await (const v of s) f(v)` | End delivery | `None` |
| `NeverFails` | `return 1` | No escaping failure | `fn f() -> i32 { 0 }` |
| `ReleaseFailureOnly` | `{ const s = items() }` | Only an end can fail | `Result for an escaping end error even without a written throw` |
| `WrittenFailurePossible` | `throw e` | Written error path | `return Err(e)` |

## 14. Rights and backing

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `OriginExtent.Leaf` | `return p.x` | ResultOrigin path, access and input depth | `&a.x` |
| `OriginExtent.Common` | `return p` | ResultOrigin path, access and input depth | `&a.x` |
| `OriginExtent.Subtree` | `return p.items` | ResultOrigin path, access and input depth | `&a` |
| `UseAction.Read` | `x+y` | Use order, support and until | `a.x` |
| `UseAction.Change` | `xs.add(x)` | Use order, support and until | `a.x = v` |
| `UseAction.Take` | `move(x)` | Use order, support and until | `let next = x` |
| `UseAction.Put` | `x=y` | Use order, support and until | `slot = value` |
| `UseAction.Lend` | `see(x)` | Use order, support and until | `&x` |
| `UseAction.End` | `xs.clear()` | Use order, support and until | `drop(x)` |
| `Subject.PlaceId` | `p.x` | Use.subject | `a.x` |
| `Subject.SlotId` | `f(g())` | Use.subject | `let x = v` |
| `Subject.ConstantId` | `f(1)` | Use.subject | `2i32` |
| `Recipient.PlaceId` | `p.x=v` | Use.recipient | `a.x = v` |
| `Recipient.SlotId` | `const y=x` | Use.recipient | `slot = v` |
| `Recipient.Callee` | `f(x)` | Use.recipient | `f(v)` |
| `Recipient.Thread` | `saveReport()` | Use.recipient | `t.background(site)?` |
| `Recipient.None` | `return v` | Use.recipient | `return v` |
| `PartPath.FieldPart` | `p.x` | TypeContents edge and selection | `a.x` |
| `PartPath.ArmPart` | `is<A>(v)` | TypeContents edge and selection | `Some(x)` |
| `PartPath.ArgumentPart` | `xs[0]` | TypeContents edge and selection | `Vec<T>` |
| `PartPath.WeakPart` | closed part edge | the supplied type and position | Follow only the published edge labels. |
| `PartPath.DeliveryPart` | `r.f()` | TypeContents edge and selection | `&view` |
| `PartPath.InputPart` | `f(x)` | TypeContents edge and selection | `f(x)` |
| `PartPath.ResultPart` | `return x` | TypeContents edge and selection | `return x` |
| `PartPath.ImplementationPart` | `const r: Reader = x` | TypeContents edge and selection | `impl Shape for Circle {}` |
| `PartPath.CapturePart` | `() => x` | TypeContents edge and selection | `env.x` |
| `Retained.TypeId` | `new X()` | project on checked actions and flags | `drop(x)` |
| `Retained.PlaceId` | `p.x` | project on checked actions and flags | `drop(a.x)` |
| `Retained.RemainingPartsId` | `xs.clear()` | project on checked actions and flags | `tail.rev()` |
| `Retained.ActionId` | `x=y` | project on checked actions and flags | `x.try_release()` |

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

The constructor representation in selection/constructors must account
for a release reached under Select as well as a guard on RunEnd. A flag
can prove that a complete receiver exists even when Rust cannot prove
initialization of its separate locals. Keep contiguous guarded storage
for that receiver. A partially initialized object never runs its hook.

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
