# 3. Loans and releases

Which form a loan has in Rust, which rules this backend keeps for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan` | the form of each loan; which types contain a loan for reading or for change | whether a loan is allowed |
| `layout/release` | whether Rust may release a type by itself | the order of releases, which is in `Program` |
| `emit/operations/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/values/place` | a place as an expression: field, element, arm, referent, payload; its address | |
| `emit/slots/moved` | whether Rust follows a place, and moves out of it | |
| `@program/targets/releases`, `@program/targets/exits` of the shared compiler | the lists of releases of a body without those that do nothing; the exits of each operation, and which releases can fail | what this target adds: the types of `layout/release`, and the places of `emit/slots/space` |
| `emit/slots/plan` | builds both for a body, with everything else that is known about it before it is written | |
| `emit/slots/space` | which slots are in a `Space` | |
| `emit/slots/variable` | the block in which each variable is declared: the innermost one with every use of the slot and of each loan that can come from it. A release that runs behind a finalizer is a use there. | |
| `emit/slots/mention` | these uses | |
| `layout/step` | which types are released by steps ([section 9](#9-deep-structures)) | |
| `emit/control/scope` | which releases belong to each way out: the end of a scope, `return`, `break`, `continue`, an error | |
| `emit/releases/handler` | the labelled blocks around statements that release the same when they fail | |
| `emit/releases/release` | the statements of a list of releases | when a list applies |
| `emit/releases/ending` | how one value ends | |
| `emit/releases/flags` | an owner that is there only on some ways | when the flag changes: `flags` in `Program` |
| `runtime/storage/place`, `runtime/storage/space` | addresses that Rust has no expression for, and taking from and filling a place that Rust does not follow | |

## 2. The forms of a loan

| Form | Rust | Reads | Changes |
| --- | --- | --- | --- |
| value | the type itself | the value | no |
| reference | an input `x: &T` | `*x` | no |
| reference for change | an input `x: &mut T` | `*x` | yes |
| pointer | `*const T` | `*p` | no |
| pointer for change | `*mut T` | `*p` | yes |
| view of a slice | `&[T]`, `&mut [T]` as an input, else `*const [T]`, `*mut [T]` | elements | as its type says |
| loan of a union | a pointer that can be null, or the enum of the loans of its arms ([section 4](#4-loans-that-can-be-missing)) | after a test | no |

**Why raw pointers.** A reference in a variable is a promise to the Rust compiler for as long as it is used: nothing else changes the place, and with `&mut` nothing else reads it. The rules of the language are finer. The borrow checker refuses 7 of 13 programs that the shared compiler has proved, for example two elements of one list (R1). A raw pointer promises nothing. It costs the same: the sum of a list takes 0.034 ns for each element in both forms (R3).

**Why references as inputs.** For the time of one call the promise is right, because the shared compiler has proved that the inputs of a call do not overlap where one of them is for change. The optimizer uses it. It is also what a programmer writes.

**What Miri checks.** Rust has not decided its rules for references and pointers. There are two proposals, Stacked Borrows and Tree Borrows. The rules of [section 5](#5-rules-for-loans) are defined in both (R2, R19), and the tests run in both.

**Structs that contain loans** have pointers as fields. They need no lifetime and no parameter:

    pub struct View { pub from: *const Image, pub count: *mut i32 }

## 3. Which form a loan gets

The form depends on the closed type and on the access. It is the same in a variable, a field, a capture, a result and a slot of a table.

| Type | Loan for reading | Loan for change |
| --- | --- | --- |
| number, `boolean`, `Index<N>`, a union of only these and `null` | the value | pointer |
| other union | loan of a union ([section 4](#4-loans-that-can-be-missing)) | pointer to the whole union |
| `Slice<T>` | view | view |
| function | the two pointers of the value ([part 4](04-functions.md#6-function-values)) | pointer to the variable with the value |
| interface | `*const dyn Shape` | pointer to the variable with the value |
| a loan, such as the content of a variable of the type `borrow<T>` or `mut<T>` | the same loan, for reading | pointer to the variable |
| everything else | pointer | pointer |

| Where the loan is | A pointer of this table is there |
| --- | --- |
| input of a function | a reference: `x: &T`, `x: &mut T`, `x: &[T]` |
| input of an async function or a generator | a pointer. Its body goes on after the call has returned, so the time of one call is over. |
| slot that names a place whose way is fixed | nothing: every use is written as the place itself |
| shared loan from a shared reference input through plain fields | a shared reference |
| any other slot, result of a function, field, capture, item of a list | a pointer |
| input of a library | what the library declares ([part 6](06-libraries.md#5-forms)) |

**Why a loan of a number is its value.** Nobody can change the place while the loan for reading lives, and a number has no address that a program can see.

**A slot that names a place.** Keep the place of an immediate operation. A temporary that only names that place during the operation has no address variable. Evaluate the base, indices, arguments and right side once in the order and failure regions of Program. A field update on a local writes the field itself. For a call that takes a reference during the call only, pass a reference to the selected place with the requested access. Never reborrow the whole owner to access a field beside a live sibling.

A shared reference input lives throughout the body. A shared loan slot
defined from it through plain fields can therefore keep a shared reference
across blocks and suspension. Stop at a stored address, owner payload or
cell. Coerce to an address when storing in an address-bearing representation.

A single-use loan passed to a nonretaining call can name its place across
other address formations, scalar copies and constants in the same block.
Stop at a write, move, release, call, suspension or check that can leave.
For mutable access every other place operand must have another root or
diverge at a plain field. If disjointness is unknown keep the address.

Other loans kept in variables, fields, captures, results or alongside another element loan keep the verified address. Use the result origins of the selected signature, including lends and lendsInput. A guard, iterator, view or task that retains an input keeps its address even when the result is immediately consumed. Failed acquisition still runs its planned releases. Preserve the original allocation and access rights on projections. Do not infer retention from a type name or the result of a Rust compilation.

**A retained loan has an address.**

    export function go(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }

    pub fn go(a: &mut i32) {
        let p: *mut i32 = &raw mut *a;
        unsafe { *p = 5; }
    }

The crate denies unsafe_op_in_unsafe_fn. Each unsafe expression covers just the operation that requires it. The following rules give the justification once for each kind of generated expression. Runtime and library code state the reason at the operation. Keep operand evaluation, other calls and cleanup outside it. An address passed as data alone does not make a function unsafe. State the caller's obligation at an unsafe declaration and discharge it at every direct, erased or indirect call. A public safe wrapper must establish it from its own typed inputs.

| Unsafe expression | Required proof |
|---|---|
| Kept loan or captured place | The selected path is live with the access of the original loan. Sibling access does not retag the owner. |
| Pointer projection or element | The selected arm, extent, alignment and initialization are known at the access. An acknowledged projection has the source caller’s range obligation. |
| Partial storage and release | The verified plan selects exactly the initialized part for one move, replacement or destruction. |
| Internal call or dispatch | The selected signature supplies the input origins and access. An erased entry has its matching live environment. |
| Native call or intrinsic | The binding supplies the ABI, layout and preconditions. Only a proved impossible arm may be unreachable. |

**At a call** a pointer becomes a reference and ends with the call: `scale(&mut *p, 2)`. A place in a variable is lent as `&mut tx`. An input that is a reference is lent on as `&mut *a`.

**A loan of a loan.** A place that holds a pointer is read through it, so a loan of `p` for the place that it refers to is the same pointer. Only a loan for change of the variable itself, such as `mut<borrow<T>>` inside of an environment, is a pointer to a pointer.

At the public Rust boundary, a read scalar named as a direct origin
of an aggregate result takes `&'a T`. Copy its value once into the internal
call. Keep the result tied to that lifetime even though the scalar field
has a value representation.

## 4. Loans that can be missing

Pointer arms use `NonNull` so Rust represents optional addresses with a
null pointer for absence. Use `NonNull::from` for a reference. Only an
already raw loan needs the non-null proof at its conversion. A shared
list reference supplies its slice directly through `as_slice()`.
A projection uses `as_ptr()` for reading only.
The verifier grants no write permission through this representation.
When borrowing an owned enum, match its address and take the payload
address once. For recursive arms use the payload of the storage block.
When copying the loan, copy its tag and pointer. A copy of the value
through it instead clones the payload and rebuilds any owning block.

A loan for reading that can be missing is a loan of a union with `null`. **The loan for reading of a union is the union of the loans of its arms.** It does not refer to the stored union:

| Union | Loan for reading |
| --- | --- |
| `int32 \| null` | `Option<i32>`, the value |
| `V \| null` | `Option<NonNull<V>>`, one pointer, null for absence |
| `Shape \| null` with an interface, or a function type | `Option<NonNull<dyn Shape>>` for the interface, a nullable pointer to the handle for a function |
| `A \| B`, `A \| int32` | `Union_1_Loan`, an enum with the loan of each arm |
| `A \| B \| null` | `Option<Union_1_Loan>` |

    function find(m: Map<string, Row>, k: string): borrow<Row | null, m> { return m.get(k); }

    // The lowered lookup returns Option<NonNull<Row>>.

- **From `V` to `V | null`** nothing happens: the pointer is the same, and it is never null for a `V`. After the test `=== null` the loan of `V` is the pointer again.
- **It is made** from a stored union by a `match` for reading: `Union_1::lent(p)` gives the enum of the loans, and `optional(p)` the pointer to what is inside of an `Option`, or null. The arm cannot change while the loan lives. A loan of `V | null` made from a loan for change of the whole place is made in the same way.
- **`Widen` of a loan** to a union with more arms is a `match` that gives the same loan as another arm. So the address of the object stays: two loans of one object are equal, and `x.n.store(5)` on an `Atomic` behind `x: A | B` changes the object itself.
- **A test** asks for the arm of the loan, or `is_none()`.
- As an input, a pointer that can be null and a `Union_1_Loan` have the same form as everywhere else, not a reference.
- A record, an array or a slice with a union inside is lent as a whole and never widened. The loan of the union is made when the field or the element is lent.

`mut<V | null>` is something else: through it `null` can be stored. It is a pointer for change to the whole place, `*mut Option<V>`, and cannot be widened. A loan for change that can be missing does not exist in the language.

**A walk along a chain** shows both:

    let p: mut<Node | null> = head;
    while (p !== null) { p.value += 1; p = p.next; }

    let mut p: *mut Option<Block<Node>> = head;
    while (&*p).is_some() {
        let node = (*inside(p)).payload().cast_mut();
        (*node).value = (*node).value.wrapping_add(1);
        p = &raw mut (*node).next;
    }

It takes 1.01 ns for each node, and with references by hand 1.25 ns (R19).

## 5. Rules for loans

The shared compiler has proved that the loans of a program are right. Rust checks nothing about raw pointers, and it trusts every reference. So the output keeps to the proof by these rules. Each has one owner in the code. No pass reads the finished statements again: it would have to repeat the decisions of the owners from their results.

| | Rule | Owner | Shown by |
| --- | --- | --- | --- |
| G1 | A loan is made only by a `Borrow` of core or by an operation that lends, with the access that it states: `&raw const place`, `&raw mut place`, or a function of the runtime for an element and for what is inside of an `Option` or an enum. Use the original raw base for arm projections and a shared match only for the address. | `emit/values/place`; `emit/types/environment` and `emit/types/interface` for the type behind a function value and an interface value. `printer/code` prints the selected access with `place::project`. | structure |
| G2 | Rust references are for call-local inputs. For every pointer input named by the result origins, keep the original raw pointer through calls, closures and returns, including loans held in a result. The safe Rust export and native adapters bind the actual lifetimes at the boundary. | `emit/operations/call`, `emit/adapters` | the type of the row in `tree`, structure |
| G3 | The order of core stays. An operation runs later than in core only as an operand of another one, and only if `nesting` allows it. A release stands at the edge that `Program` names, and in its order. | `emit/frame/source` asks `nesting`, `emit/slots/plan` and `emit/frame/frame` write what it says | cases |
| G4 | The loans of one call stay loans of this one call. The proof that they do not overlap holds for the call. So an operation that changes something is never written inside of the inputs of another one that has a loan of it. | `nesting` | cases |
| G5 | If two inputs of a call are places in one variable and one of them is for change, each is made from its own address: `swap(&mut *at_mut(&raw mut row, i), &mut *at_mut(&raw mut row, j))`. Never take exclusive access to a containing arm, optional value or array to address a field or element. | `emit/operations/call`; `printer/code` | structure and both Miri models |
| G6 | The variable of an owner stands in a block that contains every use of each loan that can come from it. | `emit/slots/mention` with `LoanFlow`, `emit/slots/variable` | memory |
| G7 | An object that a loan can point into while its owner moves is in a `Block`, a `Vec`, a `Shared` or another block that is not `Box`. | `layout/box` | memory |
| G8 | A place behind a pointer whose value was taken gets its new value with `fill`. | `emit/operations/transfer` | memory |

**What replaces each check that Rust does not make.** A source error stops verification. A contradiction in a checked program stops emission.

| Property | Check and owner | Evidence |
| --- | --- | --- |
| Two inputs cannot overlap when one changes the other | `verify/checks/loans` of the shared compiler checks access to the reached regions at the call. G4 and G5 preserve the call boundary and the order of access. | `loans/exclusive-access`, `loans/argument-order`, `lists/exchange` |
| A move cannot invalidate a live loan | The same verifier checks moves, writes and releases against loans with later uses. G3 preserves the order. | `loans/exclusive-access`, programs: `holes` |
| A loan cannot outlive its place | `verify/releases/retention` rejects an origin that cannot be handed over. `LoanFlow` carries origins through widening. G6 gives each owner a block that is long enough. | `loans/constant-choices`, programs: `lent` |
| A value cannot be used after its end | `verify/checks/ownership` and `verify/releases/release`; for a variable also Rust | programs: `holes`, `closing`, `fault` |
| A slot in a `Space` has a value on every read | the same checked transfers; `emit/slots/store` selects the storage | runtime: `space`, programs: `holes` |
| An environment lives through the last call | `Stays.inside`, and G6 for the `Space` with the environment | cases: `closures` |
| A passed function cannot leave a dangling capture | `verify/releases/retention`; an owned environment follows the release plan | programs: `foreign` |

Every one of these programs runs in Miri with both models, which reports a use of memory that has ended, a wrong promise of a reference, a read of a place without a value, and a block that nobody has given back.

The bounds of these guarantees matter. Neither compiler can validate the `unsafe` parts of a native file or of the runtime. The runtime has tests of its own in Miri. A native file has the contract of its declaration.

A checked element projection carries its closed `Bound` operation in
`ElementStep(index, bound)`. The host failure edge exits before any
address computation. Keep the link when forming the place even across
a move or a later use of the loan. An absent bound can reflect a proof
in the program.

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

| Operation | Output |
| --- | --- |
| `Move` of an owned variable | `x`. Rust knows then that the variable is empty. |
| `Move` out of a field of a variable | `x.field`. Rust follows this too, and frees the other automatic fields at the end of the block. |
| `Move` out of an element, of an arm or from behind a pointer | `take(address)`, which reads the value and leaves the place empty |
| `Write`, first | `let x = v;`, or `x = v;` if the variable is declared before |
| `Write`, replacement of an automatic value | `x = v`, `*p = v`. Rust frees the old value. |
| `Write`, replacement of a planned value | the new value into a name, release of the old one, then the store. If the release can fail, its error waits, the new value is written, and then the error goes on. |
| `Write` into a place that is empty | `x = v` for a variable and its fields. Behind a pointer `fill(address, v)`, because `=` would free what is not there. |
| `replace(place, value)` | `exchange(address, v)` of the runtime: the old value is the result |
| `exchange(i, j)` | [part 2](02-values.md#6-lists-and-slices) |

A planned value behind a pointer is taken by its release, so the store after it is always `fill`. Its automatic fields went with it.

## 7. Releases

**What Rust releases and what we do.**

| Group | Types | In Rust |
| --- | --- | --- |
| nothing to do | numbers, `boolean`, loans, arrays and classes of these | `Copy` |
| automatic | text, lists, maps and `Shared` of values without a hook; classes, records, unions and arrays of these | Rust frees them at the end of their block, on every way out |
| of a library | structs of a crate, such as a file or a lock | the type as it is. Its `Drop` is right, but the plan says when: `drop(file)` stands where the release is due. |
| watched | `Shared<T>` without a planned part, if the program has a `Weak<T>`, which sees when the last owner ends | `drop(x)` where the plan says |
| planned | everything whose release runs a function of the program, can fail, or releases a part that is planned, watched or of a library; every type that can contain itself ([section 9](#9-deep-structures)); tasks, sequences, guards; interfaces, because an owned value has its object in a block; function types of which some value in the program owns something | a struct without `Drop`, with a function `release` |

For the planned group the moment and the order are part of the language, and `Drop` of Rust has another order for fields, elements and captures, and for a variable that is filled late (R4). It also cannot give an error. For the automatic group nobody can see the moment. Rust frees at the end of the block, as in a program by hand. A value that is replaced is freed at once.

Use the shared `Releases` with `kept` set where Rust does not supply
a required plain release, including manual storage and recursive groups.
Ask `Exits` which edges occur and which have work after filtering. Keep
the obligation for watched values even if the Rust type implements
`Drop`. Consume the result for this step from `Releases.fails`, which
can be narrower than the type effect for a known closure. Use the
published replacement, shortening and end effects at the operation.
No second scan of captures or replacement expressions decides failure.

**A type is planned as a whole.** If one closure of a function type owns something, every value of this type has a release. If the shared compiler knows the function of a value, its environment is ended directly.

**The release function of a type** follows `Cleanup`: the hook with a loan of the whole value, then remaining fields in reverse declaration order, elements in descending order, the active union arm and owned captures in reverse acquisition order as applicable. A partially built value has no whole-value hook. A hook never propagates an ordinary body error. Its own cleanup can fail. It takes the value:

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

**Lists.** The plan comes from `Program`. A list of releases is written at each way out of its scope: the end of the block, before `return`, `break` and `continue`, and in the handler of a failure. Releases of automatic values are left out.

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

- **Two labels** and no `Result` of the block: Rust then follows exactly which variables have a value on each way (R5). The costs are those of `Drop`: 5.47 ns against 5.49.
- If nothing has to be released on failure, the call is `write(&mut tx, items)?`. Most calls have this form.
- Operations one after the other that have the same list on failure share one group. The list of a failure has the releases of all scopes up to the next `try` of the program, the inner scope first. A variable that is declared in such a group and used behind it is declared before the group. A statement with blocks of its own is not part of a group: its blocks have groups of their own.
- An error of the plan inside of a release goes on as the language says: here `Tx::release(tx)?` gives the later error and drops the earlier one.
- Two operations with different lists are never in one statement: the first one gets a name. An owner that a list names always has a variable.
- **Owners in inputs.** Until every input has succeeded, the earlier owners remain where the release list for a failed input names them. Only then does the operation take them ([part 4](04-functions.md#4-order-of-reading)).
- **A way through a finalizer of the program.** A list ends at the next finalizer around the operation. The rest of it is written behind the finalizer ([part 4](04-functions.md#11-errors)).
- A list belongs to an edge of an operation: `completed`, `failed`, `closed`, `left`, `released`, and `yes`, `no`, `ended` for those that branch. `emit/releases/release` takes it from the edge and never works it out.
- **`closed` and `failed`.** A task that is closed goes on with a failure that has the mark ([part 5](05-tasks-and-threads.md#6-closing)). Use the list of the actual edge. The closing edge bypasses handlers and enters surrounding finalizers. Share a generated suffix only where both release lists, flags and continuations agree. A handler reachable only through `released` still needs its own code and error route.
- **Resuming after a finalizer.** Release exactly the scopes between the
  route source and its destination. A failed cleanup replaces the original
  jump. When execution resumes, its destination is the next finalizer or
  the enclosing catch, whichever comes first. A value still in scope at
  the catch belongs to the continuation there. Use this same interval to
  select actions and to decide whether their releases can fail.
- **Crossing a catch on a jump.** Group the verified scope exits in their original order by the handler surrounding each scope, stopping at the next finalizer. Check accumulated failure before leaving each handler. A failed release inside the protected block must reach its catch before consuming outer locals. A failed release of an outer local must bypass that catch.
- **A result that nobody gets.** If a release fails on the way of a `return`, the caller gets the error, and the result that is already stored has to be released. The exit `(return, released)` has a list of its own for this, written in the handler around the releases of the scopes that are left.

**Flags.** An owner that is there only on some ways is kept in a `Space` beside a `bool`. The shared release plan owns guard selection, scope lists, flag reads and changes by operation. Rust only assigns storage and names and emits those changes. The facts `flags` say when the `bool` changes, and a release reads it. For automatic values none is needed: Rust has flags of its own for variables.

**Construction.** Use a Rust local per field when the constructor can keep
the fields separate until it returns. Writes initialize those locals in
program order. A return moves them into the struct. An error leaves their
destruction to Rust. Keep the shared release list for every hook. A use of
the whole receiver before return, or a release of the whole receiver while
a hook can run, requires the fields together. A projection of a single
field may use that field's local directly.

**A `Space`** is storage for one value outside Rust's ordinary initialization
tracking. Use it for guarded moves, addressable construction, partial moves
with explicit releases and closure environments. Its `MaybeUninit<T>` never
drops a value. The Rust plan must account for storage on every exit.
A shared `plain` step is sufficient when present. Implicit copies, including
text, may have no such step. For an addressable object keep a guard for each
such field that can own native memory. Arm it at initialization and disarm
it on transfer or destruction. Never drop an unwritten field. An overwrite
ends the old value before installing the new one. A finalizer that abandons
a pending result also ends its native storage.

**A call that never ends** has the type `!`, and Rust knows that nothing follows it. An owner that is still there is not an error.

**Panics.** The output and the runtime raise none. A panic of a crate ends the program at the call into the crate, before a frame of the program is left ([part 6](06-libraries.md#7-links-and-calls)). So Rust never releases the variables of a function in which an element or a planned value was already taken, whatever the profile says.

## 8. Releases that fail

**One run of releases.** `emit/releases/ending` writes the steps for a scope, several scopes on the same exit, fields or captures in the order of the plan. Each step occurs once. A step that cannot fail is a plain call. Use the same accumulator for one step or several. A later failure replaces the earlier one.

    let mut pending = failure;                       // on an already failing edge
    if let Err(next) = Tx::release(b) { pending = next; }
    close(&mut a);                                   // cannot fail
    return Err(pending);

The generated `Collect` statement starts a `Result<(), Failure>` for a run
of releases. Each `Attempt` passes its result to `remember`, which keeps a
close mark when replacing an error. `OnError` runs any additional exits or
abandoned result before passing the final error to its destination.
Use `Release` for actions known to succeed and `TryRelease` for actions
that can fail. At an erased boundary the table entry always returns a
result. The calling site can require success only with the corresponding
shared proof. Closing is described in [part 5](05-tasks-and-threads.md#6-closing).

On a successful edge start with `Ok(())` and store each new error as
`Err(next)`. Continue the original transfer only if it stays `Ok(())`.
Otherwise take `released` with the last error. A catch observes the
replacement installed, a cleared collection empty, and a shortened list
at its new count. The loops over elements keep the last failure in the
same way. Map entries end in reverse insertion order, value before key.

## 9. Deep structures

A chain of any length can be released: the release of a type that can contain itself uses no native stack that grows with the depth. Order, "exactly once" and errors are those of nested releases. The rule holds for every target. Rust's own `Drop` ends the stack at 1,000,000 nodes (R5).

**Which types.** `Releasing.group` of `Program`: a release of `A` releases a `B`, through a field, an arm, an element, an owned capture, the class behind an interface value, or the value of a `Shared`. Types that lead back to each other are one group. **Every type of a group is planned**, also without a hook, because Rust's own `Drop` would call itself. The plan of `Program` lists these releases too and marks them `plain`. For all other types a plain release is left to Rust.

**The form.** Each recursive struct or enum implements `Step`. The
runtime owns a stack of addresses, callbacks and sequence cursors. Its
root lives in `ManuallyDrop`. Each callback consumes the owner at one
address and queues disjoint parts in reverse order of execution.
`emit/releases/step` reads the checked parts and the group identity.
A hook runs before the fields. Its failure is saved while the remaining
work continues. A member outside this group can use its usual release.
For a chain with a text field and an optional next node the shape is

    unsafe impl tsonic_runtime::Step for Node {
        unsafe fn step(at: *mut Self, steps: &mut tsonic_runtime::Steps)
            -> Result<(), tsonic_runtime::Failure> {
            steps.native(&raw mut (*at).field0);
            steps.visit(&raw mut (*at).field1);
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
- **A part of another group or of none** is released by a call, as everywhere else. A release that a hook starts comes from outside of the group and has a list of its own.
- **A container of planned values**, such as a list of lists of values with a hook, gets the release function of its element: `release_list(list, Row::release)`. It needs no steps outside of a group.
- **Closing a chain of tasks** is not a release of this kind. It runs bodies of the program, and each body is a call ([part 5](05-tasks-and-threads.md#6-closing)).

By steps a node takes 19 to 20 ns, and by nested `Drop` 30 ns (R5).

## 10. What the platform releases by itself

- Texts, lists of automatic values and other types with a form of the language, at the end of the block of their variable. A value that is replaced is freed at the store.
- Structs, enums, arrays and `Option` of these, field by field.
- The automatic locals and the inputs of an async function, when its future ends or is dropped.
- Everything else is released by the plan. Rust has no collector and no finalizer that could do more.

For an infallible planned release the emitter calls
`tsonic_runtime::Release::release(owner)`. Generated structs implement
the trait in cleanup order and enums select the active payload.
`Option`, fixed arrays, lists and maps implement it once in the runtime.
A collection mutation uses the same implementation when the shared
`releasedElement` and `Releasing` say it releases an owner. For a map
replacement, release the displaced value before installing the new one.
Keep the original key and position. Install the replacement even after
failure and only then propagate the error. During clear, pop from the end,
release the value before the key, and retain the buffers. Rust storage
destruction never invokes this trait implicitly. Fallible releases need
the error path of section 8. A shrinking resize drains the suffix in
reverse order and keeps the last failure after finishing every release.

## 11. Tests

| Proof | Group |
| --- | --- |
| only the owners of G1 write an address or a cast, and references are written only as inputs | structure |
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
anything, and reborrows the returned pointer for that lifetime. An
ordinary scalar read represented by a value needs no wrapper. A nullable pointer loan becomes `Option<&'a T>` on both sides of
the boundary. Convert its present arm to or from `NonNull` in the
adapter. A result with stored loans uses an opaque
`Borrowed<'a, T>` with a private value and lifetime marker. A common
lifetime binds every contributing input. An owned input carrying that
loan transfers its wrapper inside the adapter. For planned storage
the nested type is `Borrowed<'a, Owned<T>>`, so dropping the outer
wrapper releases the owner while the inputs are still live.
For an aggregate input whose loans do not occur in the result,
`TypeContents.reads` and `changes` tell the adapter to retain the wrapper
with an elided lifetime. Include nested fixed arrays and containers.
For a read union with multiple payloads wrap the entire loan enum when
any arm carries an address. Keep scalar unions by value and use
`Option<&T>` for a single nullable pointer. A consuming parameter transfers the wrapper.
A read parameter borrows it and projects the value for the call. If the
result depends on that input, its lifetime cannot exceed this borrow.
Independent field lifetimes and mutation through replaced providers
still need closed loan positions from the shared program.

For an owned input or result with planned release, the Rust boundary
uses `tsonic_runtime::Owned<T>`. Store the value and its release function
together. The adapter checks the loop before transferring an input, even
for the first poll of an async entry. Until then the caller's wrapper
retains the obligation. A successful result receives the release policy
of its closed payload. Explicit release returns the failure. Drop reports
a failure through `start::unhandled`. A transferred wrapper has no value
to release. The same rule covers captured functions held by native code.
