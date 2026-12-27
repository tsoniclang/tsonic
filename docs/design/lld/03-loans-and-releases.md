# 3. Loans and releases

Which form a loan has in Rust, which rules this backend keeps for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan` | native representation of the delivered loan, support and access | deciding legality |
| `emit/slots/space` | Rust drop guards and retained releases | the order of releases, which is in `Program` |
| `emit/operations/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/values/place` | a place as an expression: field, element, arm, referent, payload; its address | |
| part 0 control and part 24 projection | starts, flags, work, ends and destinations | native layout |
| `emit/frame/source` | ordered uses, last uses, saved indices and supports | deriving lifetime from spelling |
| `emit/releases/ending` | ordered actions, outcome branches and labels | selecting a language destination |
| `emit/releases/release` | release policies of built-ins that displace or wrap values | inferring omitted hooks |
| `emit/releases/flags` | native representation of ordered changes | adding language changes |
| `emit/releases/step` | direct and iterative release of ordered parts | following a borrowed edge |
| `runtime/storage/place`, `runtime/storage/space` | addresses that Rust has no expression for, and taking from and filling a place that Rust does not follow | |

## 2. The forms of a loan

| Form | Rust | Reads | Changes |
| --- | --- | --- | --- |
| value | the type itself | the value | no |
| reference | an input `x: &T` | `*x` | no |
| reference for change | an input `x: &mut T` | `*x` | yes |
| pointer | `*const T` | `*p` | no |
| pointer for change | `*mut T` | `*p` | yes |
| slice | `&[T]` or `&mut [T]` with proven lifetime, otherwise saved range or erased slice | elements | as authorized |
| optional loan | Option of the chosen representation | active payload | as authorized |

Use the least demanding native form that satisfies every use. Read the actual backing and required parents, including cleanup. A field can be a reference where its lifetime is expressed by a parameter of its Rust type. `class View { … }` with a single read from outside can use `struct View<'a>{ from:&'a Image }`. A dynamic choice of origins may require a shorter common lifetime, saved paths or private erasure. A single long-lived reference is wrong if it grants or freezes too much access.

Use Miri under both available borrow models on representative raw operations. It supplies evidence for exercised paths. The proof must also apply on other paths. Inside unsafe functions require explicit unsafe blocks. Never wrap the entire translated body.

## 3. Which form a loan gets

Use part 0 Slots and places and Verified bodies. InputSlot and CaptureSlot name arguments and environment fields. Give localSlot and constantSlot Rust bindings, temporarySlot a single-use local, loopSlot storage across rounds and resultSlot storage across finalizers. Use Own for a Rust move, Read for a shared borrow and Change for an exclusive access at its allowed use. Preserve accessibility of the same backing when the ABI needs erasure.

| Type | Loan for reading | Loan for change |
| --- | --- | --- |
| number, `boolean`, `Index<N>`, a union of only these and `null` | the value | pointer |
| other union | loan of a union ([section 4](#4-loans-that-can-be-missing)) | pointer to the whole union |
| `Slice<T>` | view | view |
| function | pointer to the handle ([part 4](04-functions.md#6-function-values)) | pointer to the variable |
| interface | trait reference or mixed read per part 4 | pointer to the box slot |
| a loan, such as the content of a variable of the type `borrow<T>` or `mut<T>` | the same loan, for reading | pointer to the variable |
| everything else | pointer | pointer |

| Where the loan is | A pointer of this table is there |
| --- | --- |
| ordinary input | `&T` or `&mut T` for the promised interval, including any valid result reborrow |
| suspended body | keep a proved external origin, or own the backing and save its projection before suspension |
| fixed single-use place | use the place at the approved operation, preserving any saved effects |
| slot, field, capture, result or collection | use a typed reference if the checked uses admit Rust's access interval, otherwise a stable owner and path, then an erased address only if needed |
| input of a library | what the library declares ([part 6](06-libraries.md#5-forms)) |

Load a scalar by value only for an equivalent read. A result or provider needing the backing keeps its reference.

**A slot that names a place.** Keep the place of an immediate operation. A temporary that only names that place during the operation has no address variable. Evaluate the base, indices, arguments and right side once in the order and failure regions of Program. A field update on a local writes the field itself. For a call that takes a reference during the call only, pass a reference to the selected place with the requested access. Never reborrow the whole owner to access a field beside a live sibling.

For `n += 1` through an unchanged `mut<int32>` input, a temporary loan used only to access that same referent can share the input binding. The borrow has no saved index, conversion or other evaluation. Each load and store stays at its checked step. If the temporary itself must be passed, stored or returned, keep its own representation unless part 0 grants placement at that use.

A checked simultaneous use supplies the access for each operand. Keep the two values actually produced at the branch. For `if(c){p=a; q=b}else{p=b; q=a} edit(p,q)` with mutable loans from disjoint inputs, Rust can use the following form when there are no intervening effects.

    let (p, q) = if c { (&mut a, &mut b) } else { (&mut b, &mut a) };
    edit(p, q);

The checker alone compares dependent observations. Both p and q can have either backing. The two sets cannot prove an overlap or authorize access. A branch assigning both to a for simultaneous mutation is refused before emission. When a tuple cannot express the required interval, carry the actual projection of each argument. Do not form references to every possible backing.

For each operation or action use `uses` in order. Read and Change access the indicated projection. Take consumes, Put initializes, Lend establishes the supplied right and End belongs to its action. Keep Place and Slot recipients in their holders. Transfer Callee and Thread recipients at their named uses. None has no receiver. For each support follow at, backing and through. Keep a required parent even if a wrapper dies. Retain every evaluated index and honor inclusive until and last limits, including actions. Pin backing when stableAddress or a Rust address requires it. Otherwise reproject if cheaper.

Use FieldStep to index the actual layout and SharedStep to match the active member's field. ElementStep and EntryStep retain their position and backing. ArmStep matches the payload. TargetStep follows a loan. PayloadStep reaches through Shared or a guard. Pin freezes just the selected identity. Unpin does not reevaluate the destination.

For `f(xs[i],xs[j])` the source rights are already checked. Evaluate i, j and bounds checks at their original points. For disjoint mutable projections from a slice `xs: &mut [i32]`, use the original base for both addresses. Project with raw casts, without reborrowing the whole slice or comparing i and j again. The following names the common base for clarity.

    let base = (&raw mut *xs).cast::<i32>();
    let p = unsafe { base.add(i) };
    // Evaluate j and check its bound here.
    let q = unsafe { base.add(j) };
    unsafe { f(&mut *p, &mut *q) }

A Vec may supply each address through its own as_mut_ptr. Keep the backing stable. Form narrow references only for the required interval. Test two simultaneous slice changes under both Miri models. Two slot numbers do not prove two allocations. A shared loan never grants a mutable reborrow. Avoid reconstructing a whole owner behind live projections. A local loan `let p:mut<int32>=a; p=5` can simply write `let p=&mut *a; *p=5;`.

A private erased address is necessary only if no equivalent safe native reference or saved projection exists at that boundary. The table gives the obligation per expression. Failure to establish one is a target defect unless a documented native boundary precondition is unsatisfied.

| Unsafe expression | Required proof |
|---|---|
| Kept loan or captured place | The selected path is live with the access of the original loan. Sibling access does not retag the owner. |
| Pointer projection or element | The selected arm, extent, alignment and initialization are known at the access. An acknowledged projection has the source caller’s range obligation. |
| Partial storage and release | The verified plan selects exactly the initialized part for one move, replacement or destruction. |
| Internal call or dispatch | The selected signature supplies the input origins and access. An erased entry has its matching live environment. |
| Native call or intrinsic | The binding supplies the ABI, layout and preconditions. Only a proved impossible arm may be unreachable. |

**At a call** make a reference from a raw address only at the approved use. Pass the result along its actual origins. If an erased input can escape via the result, reborrow from the original backing or the returned pointer under that contract. Never extend a temporary reference or assume the call ends the result's right.

**A loan of a loan.** A place that holds a pointer is read through it, so a loan of `p` for the place that it refers to is the same pointer. Only a loan for change of the variable itself, such as `mut<borrow<T>>` inside of an environment, is a pointer to a pointer.

At the public Rust boundary, a read scalar named as a direct origin
of an aggregate result takes `&'a T`. Copy its value once into the internal
call. Keep the result tied to that lifetime even though the scalar field
has a value representation.

## 4. Loans that can be missing

Prefer `Option<&'a V>` for a tied read. The private erased form can use Option of NonNull with a non-null, aligned pointer to a live value. NonNull conveys no permission to change V. Convert a native reference with NonNull::from. A list loan uses the slice, without reinterpreting the Vec header. The following table describes erased options.
When borrowing an owned enum, match its address and take the payload
address once. For recursive arms use the payload of the storage block.
When copying the loan, copy its tag and pointer. A copy of the value
through it instead clones the payload and rebuilds any owning block.

A loan for reading that can be missing is a loan of a union with `null`. **The loan for reading of a union is the union of the loans of its arms.** It does not refer to the stored union:

| Union | Loan for reading |
| --- | --- |
| `int32 \| null` | `Option<i32>`, the value |
| `V \| null` | `Option<NonNull<V>>`, one pointer, null for absence |
| `Shape \| null` or a nullable function | optional trait pointer, mixed read enum per part 4, or pointer to the function handle |
| `A \| B`, `A \| int32` | `Union_1_Loan`, an enum with the loan of each arm |
| `A \| B \| null` | `Option<Union_1_Loan>` |

    function find(m: Map<string, Row>, k: string): borrow<Row | null, m> { return m.get(k); }

    // The lowered lookup returns Option<NonNull<Row>>.

- Wrap a present loan with `Some(v)`. A proved absence is `None`. A niche can remove any native instruction for wrapping, but it does not remove the conversion or its access requirement.
- **It is made** from a stored union by a `match` for reading: `Union_1::lent(p)` gives the enum of the loans, and `optional(p)` the pointer to what is inside of an `Option`, or null. The arm cannot change while the loan lives. A loan of `V | null` made from a loan for change of the whole place is made in the same way.
- **`Widen` of a loan** to a union with more arms is a `match` that gives the same loan as another arm. So the address of the object stays: two loans of one object are equal, and `x.n.store(5)` on an `Atomic` behind `x: A | B` changes the object itself.
- **A test** asks for the arm of the loan, or `is_none()`.
- As an input, a pointer that can be null and a `Union_1_Loan` have the same form as everywhere else, not a reference.
- A record, an array or a slice with a union inside is lent as a whole and never widened. The loan of the union is made when the field or the element is lent.

`mut<V | null>` allows a store of null. Use `&mut Option<V>` where possible, or a protected address of the whole writable option under section 3. A pointer to its current payload would lose the replacement right.

**A walk along a chain** shows both:

    let p: mut<Node | null> = head;
    while (p !== null) { p.value += 1; p = p.next; }

    let mut p = head;
    while let Some(node) = p.as_mut() {
        node.value = node.value.wrapping_add(1);
        p = &mut node.next;
    }

This example uses ordinary Box nodes with a single native mutable chain. For an erased payload project at its own allocation and under its original access.

## 5. Rules for loans

The shared compiler has proved that the loans of a program are right. Rust checks nothing about raw pointers, and it trusts every reference. So the output keeps to the proof by these rules. Each has one owner in the code. No pass reads the finished statements again: it would have to repeat the decisions of the owners from their results.

| | Rule | Owner | Shown by |
| --- | --- | --- | --- |
| G1 | Only a checked lending operation grants a loan. Use the original base for raw projections and match only to locate an arm. | The access owners below. For inline payloads printer/code and printer/step apply `place::project` to the original base. | structure |
| G2 | Form safe references for inputs and bindings only within the proved lifetime and alias interval. | layout/loan and adapters | returned field tied to its source |
| G3 | Preserve ordered effects and the last required backing use. | emit/frame | a computed index before a failing call |
| G4 | One activation cannot authorize a later one. | emit/operations/argument | two calls returning different origins |
| G5 | Simultaneously live Rust references must honor aliasing through all projections. | emit/values/place | reversed disjoint indices and split halves |
| G6 | Backing survives each selected continuation, including close. | emit/slots/space | a saved owner and index |
| G7 | A saved address keeps allocation, provenance and access across every permitted move. | layout/loan | a transferred external view |
| G8 | An empty place is initialized without reading or dropping its previous bits. | emit/operations/transfer | install after a failed end |

The shared proofs cover source legality. A Rust writer still proves validity of its chosen layout, lifetime, alias scope, allocation and caller obligations. A native claim reports the operation, backing, interval and representation. Use it to check the boundary. No local replay of verifier internals.

**Access owners.** Inside emit, values/place, arm, view and union project storage, including loan arms. Only union changes the constness of a pointer by method. Operations/argument, call and transfer adapt checked loans. Operations/list forms the slice base. Releases/ending addresses the owner being ended. Only these roles may request raw addresses. A load belongs to place, arm, view, list, compute or Tree.dereference. Tree.verified marks an unsafe expression. List and union may mark the result of a slice or NonNull operation already in the tree.

For G2, argument, call and transfer can instead form a reference. Temporary references also serve adapters/conversion, control/control, operations/compute, map and prefix, and types/struct. They end with that use. Only emit/routine marks inputs and locals from their layout. Only emit/body binds an iterator element, which Tree marks for its round.

The printer writes raw addresses for projections and erased captures in code, captured fields in names, partial storage in parts and deferred field and arm ends in statement and step. Keep pointer casts there with the access that justifies them. Numeric casts belong to values/number and adapters/conversion.

The bounds of these guarantees matter. Neither compiler can validate the `unsafe` parts of a native file or of the runtime. The runtime has tests of its own in Miri. A native file has the contract of its declaration.

An ElementStep can have no Bound link, including a current Advance position. For a link use the original check and saved operands from part 2.

Keep the backing allocation stable through the last projected loan.
Use the element base address for disjoint list elements. Subslice and split operations derive the regions from the raw base and lengths. For map entries, project the selected occupied slot without borrowing neighbouring slots. Project the active
enum payload through its address without borrowing the whole enum again.
For an inline arm or common field, `place::project` uses `with_addr` on
the base pointer. Debug builds check that the full part lies within the
owner, allowing a zero-sized field at the end. Only a writable base gives
a writable result. A recursive arm uses the raw address stored in its
block instead, without forming a reference to the allocated value.
A temporary that supplies an address needs storage enclosing every use.
Moving a handle cannot move the storage that the address denotes.

## 6. Moves, stores and exchange

A direct move can be `let y=x` or `let y=x.field` when Rust tracks the remaining owner. An independently guarded field can use `x.field.take()`. For an address, move without reading any other field. Clear the exact occupied duty as specified. A raw read leaves uninitialized storage until the checked install. Never hand such storage to automatic destruction.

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

Use `cleanup(type)` from part 0. NoEnd has no release action. Native claims such as Text handles still drop once. Storage has plain=true. Free the allocation without language cleanup. Cleanup has plain=false. Invoke its optional hook with `&mut self` and render parts in the given order. FieldPart projects a field, ArmPart matches the actual arm, ElementsPart walks the owned storage backwards, PayloadPart enters the held value. Dispatch erased cleanups through their owner. Never reverse an already ordered plan.

At RunEnd, Always takes unconditionally. ByFlag samples its named bit. IfReady takes the Yield item directly from `Frame.ready` as in part 5. Use the slot or place `end` proof for a function's release only. None retains the full effect. Some with no closure has no environment. Some with a closure uses that nonthrowing environment end. For a hook consult its verified body effect, including release failure.

Use FunctionEnd only for its occupant. Use the action guard and LiveParts for occupancy, Frame.live for suspension and replaced(start) at a write. Close the producer once. Its own state selects the unopened inputs or the closed route.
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

Use Space only for genuinely addressable partial storage that cannot use separate Rust locals or Options. Its MaybeUninit payload has no automatic end. Track exactly the initialized pieces, including storage-only claims, through every commit, transfer and destruction. Use write into an empty address. Never call assume_init until fully initialized. No reference may cover an unwritten field. If a Rust-only claim has no checked action, honor its physical lifetime in its holder without inventing a source action.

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

## 9. Deep structures

A chain of any length can be released: the release of a type that can contain itself uses no native stack that grows with the depth. Order, "exactly once" and errors are those of nested releases. The rule holds for every target. Rust's own `Drop` ends the stack at 1,000,000 nodes (R5).

Use part 24's ownership group even for plain ends. Visit a child through Step only when that child has selected release work in this group. A zero-extent wrapper with no such work uses ordinary native drop. Keep erased dispatch on the same stack. A representation-only recursive allocation must also end iteratively.

**The form.** Each recursive struct or enum implements `Step`. The
runtime owns a stack of addresses, callbacks and sequence cursors. Its
root lives in `ManuallyDrop`. Each callback consumes the owner at one
address and queues disjoint parts in reverse order of execution.
For each checked field in a recursive group, emit/releases/step or emit/types/environment supplies a Defer row. Printer/statement takes the field address from the original Step pointer. Printer/step handles the selected enum arm.
A hook runs before the fields. Its failure is saved while the remaining
work continues. A member outside this group can use its usual release.
For a chain with a text field and an optional next node the shape is

    unsafe impl tsonic_runtime::Step for Node {
        unsafe fn step(at: *mut Self, steps: &mut tsonic_runtime::Steps)
            -> Result<(), tsonic_runtime::Failure> {
            // The two fields are initialized and disjoint. The stack owns both.
            unsafe { steps.native(&raw mut (*at).field0); }
            unsafe { steps.visit(&raw mut (*at).field1); }
            Ok(())
        }
    }

- `release_steps` pops the work, records the last failure and frees a
  block only after its queued payload steps. A last shared owner holds
  the collective weak count through every queued payload step.
- **Order.** The entry for the rest of a value is under the entries of the part that is being released. So a part is complete before the next one begins. That is the order of nested calls.
- A list is an entry whose part is the number of elements that are left, from the last to the first. An array, a map, a union and a `Shared` work in the same way with functions of the runtime.
- An entry is an address, the address of a step function and a part: 24 bytes. A step function can name itself, so no numbers are needed.
- **An interface value or a function value** in a group has its step in its own table ([part 4](04-functions.md#6-function-values)).
- **A part of another group or of none** is released by a call, as everywhere else. This includes a plain wrapper such as `class Wrap { head: Link; }`. Emit its selected Release and pass the work to its owned field. After the ordered language parts, end any remaining owned fields with selected storage work in native field order. A release that a hook starts comes from outside of the group and has a list of its own.
- **A container of planned values**, such as a list of lists of values with a hook, gets the release function of its element: `release_list(list, Row::release)`. It needs no steps outside of a group.
- **Closing a chain of tasks** is not a release of this kind. It runs bodies of the program, and each body is a call ([part 5](05-tasks-and-threads.md#6-closing)).

By steps a node takes 19 to 20 ns, and by nested `Drop` 30 ns (R5).

## 10. What the platform releases by itself

Rust releases a live local at scope exit. Struct fields drop in declaration order, locals in reverse declaration order. Neither rule establishes the required source order. Partial moves and native destruction are safe only for the initialized, unconsumed parts. Use native ends for automatic, unobserved pieces when the source interval and order allow them. For `let a=open(); let b=open(); a=open()` explicitly end old a at replacement, then b before new a on exit. An async frame may be destroyed only after the active route has consumed all observable duties.

The type selects the trait. Use Release for an infallible type and
TryRelease for a fallible one. The projected action selects the exit.
For a known empty optional callback, check success of TryRelease
without adding a failure edge. Otherwise use the supplied FailedEnd.
For a detached range the helper completes EndRemaining and returns its
last error. Match that result at Shorten before entering Completed.
Native destruction never invokes either trait implicitly.

## 11. Tests

| Proof | Group |
| --- | --- |
| only G1 owners emit raw addresses or pointer casts. Inspect lifetime and access for native references in storage and arguments. | structure |
| loans in locals, results, fields and unions (sections 2 to 6), closures made in a round of a loop, the order of releases on every way out, errors of releases | cases: `loans`, `closures`, `failure`, `unions` |
| the same cases in Miri with both models, and no block that is left | memory |
| a loan of a temporary that leaves its block, and a field that gets a value after its value was moved out | programs: `lent`, `holes` |
| owners of a library in a local, a list and a class, whose last use is before the end of their scope | command |
| a weak owner that sees the end of the last owner | programs: `weak` |
| 300,000 values inside of each other: through the last part and the first, a list, a map, a union, an interface value, an environment and a `Shared` | programs: `deep` |
| a function with many owners: the size of the output grows linearly | output |

### Public result references

For a synchronous direct loan, `emit/adapters/entry` uses the result
binding of the selected closed signature. Assign one lifetime to the
result and to every input named by that binding, accounting for the
receiver. Other inputs keep independent elided lifetimes. The root calls
the internal function once, propagates a failure before dereferencing
anything, and reborrows any erased result under that contract. An
ordinary scalar read represented by a value needs no wrapper. A nullable pointer loan becomes `Option<&'a T>` on both sides of
the boundary. Convert its present arm to or from `NonNull` in the
adapter. A result with erased stored loans uses an opaque
`Borrowed<'a, T>` with a private value and lifetime marker. A common
lifetime binds the inputs contributing to one result position. An owned input carrying that
loan transfers its wrapper inside the adapter. For planned storage
the nested type is `Borrowed<'a, Owned<T>>`, so dropping the outer
wrapper releases the owner while the inputs are still live.
For an aggregate input whose loans do not occur in the result,
carry the lifetimes of its actual borrowed fields with elision where possible, including arrays and containers.
For a read union with multiple payloads wrap the entire loan enum when
any arm carries an address. Keep scalar unions by value and use
`Option<&T>` for a single nullable pointer. A consuming parameter transfers the wrapper.
For a stored aggregate loan, borrow its wrapper for Read or Change.
For example, `make(a): origins<View,a>` gives a Rust value that
`inc(v: mut<View>)` takes as `&mut Borrowed<'_, View>`. The adapter
projects the value under that borrow. Use unsafe `Borrowed::project_mut`
only with the checked right to change this value and preserve its
internal loans. With planned release project the contained `Owned`
through unsafe `get_mut` under the same obligations. Never transfer or
replace either wrapper to obtain access. If the result depends on
that input, its lifetime cannot exceed this borrow. Test two changes
through one public wrapper and exactly one end of a planned owner.
Map Leaf to its result position, Common to the named common origin and Subtree to every affected descendant. Apply carried and inputDepth at the named input prefix. Map the receiver separately before numbering other inputs. Never end backing through a view.
For `pair(a,b): origins<View,{left:a; right:b}>` the opaque result `Borrowed<'a, View>` keeps both inputs alive. One common lifetime suffices when the fields always travel together and have no independent public projections. Preserve distinct lifetimes when fields can be used separately.

For an owned input or result with planned release, the Rust boundary
uses `tsonic_runtime::Owned<T>`. Store the value and its release function
together. The adapter checks the loop before transferring an input, even
for the first poll of an async entry. Until then the caller's wrapper
retains the obligation. A successful result receives the release policy
of its closed payload. Explicit release takes the value and reports its error. At a host boundary only, accidental abandonment of an ordinary owner reports an otherwise unhandled release error through the loop. Generated code always takes the checked route.
A value with requiresFinish requires explicit consumption. There is no automatic finish on Drop. When TypeContents.finish holds for the owned result or the value delivered by an async function, put the caller contract in the Rust documentation of its public re-export or adapter. For `make(): Work` with an @finish method, say that the caller must return the value to a consuming operation exactly once and that dropping it does not finish it. No contract on a loan or an ordinary result. Never make Rust memory safety depend on Drop running.
An empty wrapper has no remaining duty. Captures held by native code obey the same transfer and release rules.
