# 3. Loans and releases

[Lowering the checked program](../lowering.md) owns Rust form selection and the safety boundary.

Which form a loan has in Rust, which rules this backend keeps for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan` | native representation of the delivered loan, support and access | deciding legality |
| `emit/slots/space` | Rust drop guards and retained releases | the order of releases, which is in `Program` |
| `emit/operations/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/values/place` | typed field, element, arm, referent and payload expressions | |
| part 0 control and part 24 projection | starts, flags, work, ends and destinations | native layout |
| `emit/frame/source` | ordered uses, last uses, saved indices and supports | deriving lifetime from spelling |
| `emit/releases/ending` | ordered actions, outcome branches and labels | selecting a language destination |
| `emit/releases/release` | release policies of built-ins that displace or wrap values | inferring omitted hooks |
| `emit/releases/flags` | native representation of ordered changes | adding language changes |
| `emit/releases/step` | direct and iterative release of ordered parts | following a borrowed edge |
| `runtime/storage/place`, `runtime/storage/space` | safe projections and conditional duties in a place that Rust does not follow | |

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
In emit/values/place.ts the checked map entry step grants its key or
value projection at the saved index. Keep that grant on the entry
operation even if its result is passed as a pointer without a load.
Use the same access when the place continues to a field or a read.
The right to read a key never grants a write. Check a lent map value
and a shared payload behind an optional owner with the Rust compiler.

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

Use `cleanup(type)` from part 0. NoEnd has no release action. Native claims such as Text handles still drop once. Storage has plain=true. Free the allocation without language cleanup. Cleanup has plain=false. Invoke its optional hook with `&mut self` and render parts in the given order. FieldPart projects a field, ArmPart matches the actual arm, ElementsPart walks the owned storage backwards, PayloadPart enters the held value. Dispatch erased cleanups through their owner. Never reverse an already ordered plan.

At RunEnd, Always takes unconditionally. ByFlag samples its named bit. IfReady takes the Yield item directly from `Frame.ready` as in part 5. Use the slot or place `end` proof for a function's release only. None retains the full effect. Some with no closure has no environment. Some with a closure uses that nonthrowing environment end. For a hook consult its verified body effect, including release failure.

Use FunctionEnd only for its occupant. Use the action guard and LiveParts for occupancy, Frame.live for suspension and replaced(start) at a write. Close the producer once. Its own state selects the unopened inputs or the closed route.
For R11 ask `Verified.end(place)` before requesting native storage
in `emit/slots/space`. A named function or empty arrow with a proved
absent environment requires no release of that occupant. Do not create
manual storage just for such an end on a guarded move or a resumed
route. A real environment, manual field, held result and construction
state keep their own storage obligations, including on replacement.
Use the shared projection to decide work and live flags. Check mixed
occupants in `test/output/deliveries.test.mjs`.

Request part 24 `project(body,retained)` with native needs for types, places, remaining sets and actions, including containers and undelivered results. Use its work, changes, flags, regions and cases. Initialize retained flags on entry. Keep every required clear, transfer and destination even with no work.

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

**Exits.** Use direct Rust blocks when the checked paths agree with them. For a failed call and successful return that both end tx, each branch consumes tx once.

    export function save(items: int32[]): int32 {
        const tx = new Tx(1);
        const count = write(tx, items);
        return count;
    }

    pub fn save(items: &Vec<i32>) -> Result<i32, Failure> {
        let mut tx = Tx::new(1);
        let count: i32;
        'ok_1: {
            let failure = 'failed_1: {
                count = match write(&mut tx, items) { Ok(value) => value, Err(failure) => break 'failed_1 failure };
                break 'ok_1;
            };
            Tx::release(tx)?;
            return Err(failure);
        }
        Tx::release(tx)?;
        return Ok(count);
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

Part 0, Different field orders, supplies the order. Leave d missing in `if(c) this.a=first(); this.b=second(); this.a=third(); check()`. Here a1 and a3 are the first and third values.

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

For each action retain the old waiting and closing context until the selected arrival. A false guard follows success without executing the end. On actual error, save the new error in place of the old and follow this action's failure answer. Never append the original suffix after the supplied failure route. Respect Install and Lose on either path. A missing required failure route stops emission.

Write a common suffix once. Each failing action in the chain must name exactly its normal next action as the first action of its failure route. All such failures must have one Rust destination and surviving context. Keep the last error, applying each FailedEnd start's changes only on that failure. After the suffix take the supplied error destination if an error was saved. Otherwise take the original destination. Do not join across a Select arm boundary.

For `m.clear()` detach all live entries before any end. Iterate detached storage, retaining the map's allocation. A reverse cursor over the detached entries can implement this loop.

    let mut error = None;
    while let Some((key,value)) = detached.pop_last_inserted() {
        if let Err(e) = end_value(value) { error = Some(e); }
        if let Err(e) = end_key(key) { error = Some(e); }
    }
    if let Some(e) = error { break 'handler e; }

The helper consumes one detached entry per step. A handler observes an empty map even after failure. For a builtPut hit install the held new value once inside EndRemaining on both paths. There is no subsequent Write.

### The common report

In command/target.ts register the installed compiler wrapper with plan.runtime. Shared part 21 §6 resolves the exact direct dependency and the module and factory from its metadata. Use plan.failure. A direct library client supplies the resolved instance, module and exported factory to selectReport. In src/selection/report.ts resolve these with the shared failurePlan query. The checked plan alone supplies factory, report, nullable detail and kind order. No runtime-function search, target-owned field validation or default factory name. The private module does not create an entry point.

Register an adapter request at each external with a failure exit, including a fallible completion. Register an operation request at each reached construction of a language error. Pass these direct contracts to selectWithProviders. Report a provision issue before a selection issue. Compare each selected use with the checked factory. Emit the report only for reached uses. Unwrap the nullable detail for the target layout. In src/project/report.ts use the checked alternative order and require complete Rust error mapping, compatible storage and no release duty for the empty arms.

For a selected report the writer emits fault.rs as a module of the private runtime crate of this project. The runtime owns the single definitions of the checked report, the detail class, the code and kind unions and their empty nominal arms. Re-export these types under their ordinary selected names in the application. Keep the checked source factory there. This dependency direction allows pending tasks, releases and generated calls to agree on the type. Do not edit the installed runtime or retain a second report in it. Its other modules use the same public failure operations. Use the actual offered field for uncaught delivery. Print the report's public place and message from the stored text.

Select the members from the two checked unions in the detail. Validate the checked host kind cases and the integer, text and absence arms below. Preserve the checked layout's variant names. Use the ordinary input forms of the selected factory for a native error. Map the host projection of a borrowed error to a copy of its optional detail. Never convert a delivery back into a fresh report.

Use the one selected record for the Error carrier in every generated module. Its text, source place and optional host detail are immutable. The offered flag starts false for each delivery. A language failure has absent detail. A native error with no known kind has a present detail with Other. Read the message or copy the detail from a borrow. Preserve the report through catch, rethrow, a pending exit, suspension and task delivery. A replacing failure has its own report. Mark offered at the uncaught boundary only. Never round trip a report through a display string, the old private report or a last-error variable.

### Borrowing the host detail

In the generated runtime file `fault.rs` provide a borrowing view.

```rust
pub enum NativeCode<'a> { Absent, Number(i32), Text(&'a str) }
impl Failure {
    pub fn host_failure(&self) -> Option<(&'static str, NativeCode<'_>)>;
}
```

The signature describes an inherent method. Return None only for absent
detail. For a present detail match the checked nominal kind to its exact
source name. Return a borrowed UTF-8 slice, the signed number or Absent
from the stored code. Preserve embedded zeros, empty strings and zero.
This view introduces no stored tag or copy of the report. Only the host
generator assigns wire ordinals from the checked kinds. It calls the
method on the original failure. A rethrow uses that same failure.

Check the complete set of empty nominal cases once in src/project/report.ts.
Use native ErrorKind where exact. Match the system codes for process and
system file limits, buffer exhaustion and unsupported address family before
the generic fallback. Keep WouldBlock and BrokenPipe distinct. Use Other
for any remaining host error, preserving its code. Recognize the native
io error by the resolved Rust type. Read the code and kind before
formatting the message. Use the same conversion on immediate and task
failures. A display-only native error has no proven OS code.

Use src/tree/report.ts for the selected names. In src/printer/report.ts
write the project runtime module and re-export its checked types in
tsonic_types. Use the same stored offered member from the checked record
when the runtime handles an uncaught delivery. Collect the generated
file separately from the root module. For an isolated service build,
stage it over fault.rs in that project's private runtime before Cargo
compiles either crate. Refuse an incomplete selected schema. Programs
without the selected report retain the ordinary runtime.

Exercise every kind including Other, an absent detail, both code forms,
a negative and zero code, an empty and embedded-zero string, a rethrow
and a replacement error. Check that a changed generated Rust variant
name changes no source name. Refuse a missing or repeated nominal case,
a nonempty case, a wrong code type or a second source of wire ordinals.

## 9. Deep structures

Use a loop that takes the next owned link before the current allocation ends. For branching or heterogeneous recursion, represent pending work by a closed enum for the recursive group. Store owners by value and schedule child jobs in reverse execution order. A range job owns its unvisited remainder and advances before each end. Keep failure handling in the same loop. Carry forward the last end failure and visit all remaining jobs.

    while let Some(mut node) = head {
        head = node.next.take();
    }

For one owned recursive field in a homogeneous group with only bitwise siblings, read the group and ownership edges from the shared contents. A boxed optional link to the same type becomes a loop replacing the current owner with the extracted block contents. A list of that same type uses a stack of owning iterators. Push the children after the hook. Take the next child from the back of the top iterator and pop exhausted iterators. Keep the iterator until its last child has ended. Never clone a link or enqueue an address. Keep the last recorded failure across all iterations. A type or recursive wrapper directly required by an erased closure or interface step still needs the corresponding adapter. Do not remove a required adapter.

Invoke hooks with the complete value present before separating children. Follow the checked order for release and any residual storage. Use a typed iterator for list, array and map suffixes. Never recurse through native Drop on a deep owner.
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

At a direct synchronous return to Caller or CallerError with only one
action, ask shared wholeEnd for that action. For a Drop type in an
ordinary Rust binding let scope exit consume that owner after the result
has been saved. Preserve flag changes at the action. This rule excludes
construction, manual storage, pending values, suspended frames, walks,
and held replacements. Keep explicit ends at all other destinations
and where several actions require a particular order. Never extend
permission from one occurrence to another.

## 11. Tests

| Proof | Group |
| --- | --- |
| Forbid unsafe output and inspect lifetimes, projections and native reference intervals. | structure |
| loans in locals, results, fields and unions (sections 2 to 6), closures made in a round of a loop, the order of releases on every way out, errors of releases | cases: `loans`, `closures`, `failure`, `unions` |
| the same cases in Miri with both models, and no block that is left | memory |
| a loan of a temporary that leaves its block, and a field that gets a value after its value was moved out | programs: `lent`, `holes` |
| owners of a library in a local, a list and a class, whose last use is before the end of their scope | command |
| a weak owner that sees the end of the last owner | programs: `weak` |
| 300,000 values inside of each other: through the last part and the first, a list, a map, a union, an interface value, an environment and a `Shared` | programs: `deep` |
| a function with many owners: the size of the output grows linearly | output |

### Public result references

Give a direct synchronous result a lifetime tied to its actual contributing inputs, counting the receiver separately. Map Leaf to its result position, Common to the common path and Subtree to all affected descendants. Preserve carried paths and input depth. Elide lifetimes only where Rust infers the same relation. Use `Option<&'a T>` for a nullable read.

Declare borrowed fields with lifetimes. Use `View<'a,'b>` for independently available fields with distinct supports, including inside containers. A public caller can reborrow the view for mutation, without consuming its owner. Keep the incoming lifetime through every call that returns a projection. Test independent returns, two changes through one public view and exactly one end of a planned owner.

For an owned input or result with planned release, the Rust boundary
uses `tsonic_runtime::Owned<T>`. Store the value and its release function
together. The adapter checks the loop before transferring an input, even
for the first poll of an async entry. Until then the caller's wrapper
retains the obligation. A successful result receives the release policy
of its closed payload. Explicit release takes the value and reports its error. At a host boundary only, accidental abandonment of an ordinary owner reports an otherwise unhandled release error through the loop. Generated code always takes the checked route.
A value with requiresFinish requires explicit consumption. There is no automatic finish on Drop. For `make(): Work` with an @finish method, emit `#[must_use = "Finish this value exactly once by passing it to a consuming operation."]` on the Rust struct when TypeContents.finish holds. This gives callers a diagnostic even through a re-export. Test an ignored result and a consuming call. Never make Rust memory safety depend on Drop running.
An empty wrapper has no remaining duty. Captures held by native code obey the same transfer and release rules.
