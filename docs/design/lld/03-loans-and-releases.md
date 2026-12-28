# 3. Loans and releases

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/00-core-and-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/24-native-targets.md) supplies target queries.

Use shared parts 0 and 24 for rights, actions and storage permissions.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan`, `layout/layout`, `emit/types/typing` | the form of a loan, the origin parameters and the input convention | whether a loan is allowed |
| `layout/release` | whether Mojo may release a type by itself | the order of releases, which is in `Program` |
| `emit/operations/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/values/place` | a place as an expression: field, element, arm, referent, payload | |
| `emit/slots/moved` | whether Mojo follows a place, and moves out of it | |
| Shared parts 0 and 24 | control, uses, supports, flags and saved places | native layout |
| `emit/slots/plan` | native homes for the given accesses and actions | deciding which owners exist |
| `emit/slots/space`, `emit/slots/home` | which slots are in a `Space`, a `Keep` or a field of the frame | |
| `emit/slots/variable` | the block in which each variable is declared: the innermost one with every use. A release that runs behind a finalizer is a use there, outside of the `try`. | |
| `layout/step` | native step numbers ([section 9](#9-deep-structures)) | |
| `emit/control/scope` | place work at the supplied boundaries | making a new route |
| `emit/releases/handler` | checked regions as native `try` ranges | deciding which handler can catch |
| `emit/releases/release`, `emit/releases/ending` | native work for an action and a value | the ordering and failure successor |
| `emit/types/struct`, `emit/types/dispatch` and `emit/releases/step` | release methods for records and classes, dispatch values and numbered steps | |
| `emit/releases/flags` | emit checked bits and read item occupancy directly for IfReady | adding another handoff flag |
| `runtime/storage/place` | the functions that make a loan, and those that take from a place that Mojo does not follow | |

## 2. The forms of a loan

**Homes and steps.** Bind InputSlot to its parameter and CaptureSlot to the environment field. Use localSlot for a variable, constantSlot for a single initialization, temporarySlot for a prepared value or right, loopSlot for a traversal source and progress or ordinary counter, resultSlot for a pending result. Start from a slot or module constant. FieldStep selects by position. SharedStep switches on the active tag and uses that MemberField position. ElementStep uses the saved index and indicated Bound if present. EntryStep selects key or value at the same entry. ArmStep projects a known payload. TargetStep dereferences a loan. PayloadStep projects Shared or guard contents.

Let the result type perform a permitted origin conversion. A read view of a mutable span is the span itself with read access. A stored loan, erased block or partly moved object retains its existing ownership proof. State the lifetime, active arm or initialized range beside any operation that relies on it.

| Form | Mojo | Reads | Changes |
| --- | --- | --- | --- |
| value | the type itself | the value | no |
| reference | an input `x: T` | the place | no |
| reference for change | an input `mut x: T` | the place | yes |
| reference that keeps the address | an input `ref[ImmUnsafeAnyOrigin] x: T` | the place | no |
| pointer | `Pointer[T, ImmUnsafeAnyOrigin]` | `p[]` | no. Mojo refuses it: "expression must be mutable" (P18). |
| pointer for change | `Pointer[T, MutUnsafeAnyOrigin]` | `p[]` | yes |
| view of a slice | `Span[T, ImmUnsafeAnyOrigin]`, `Span[T, MutUnsafeAnyOrigin]` | elements | as its origin says |
| loan of a union | `Optional` of the loan of the arm, or a tag with the loan of the arm ([section 4](#4-loans-that-can-be-missing)) | after a test | no |

**Why a wildcard.** Mojo can reject statically disjoint projections of one base, such as `swap(row[i],row[j])`. A wildcard reference can cover live values in its native scope. It cannot extend a branch, survive a return by itself or preserve storage between calls of `step`. An untracked origin keeps nothing alive. Use the proven backing interval, with an explicit final consume wherever a dependent use would be hidden.

**A place inside something** also gets a wildcard: `unionarm`, `Space.at`, `Box.at` and the places of a map give `ref[Around[…]]`. If a function gives a reference with the exact origin of the owner, Mojo refuses to move the owner afterwards as long as any loan with a wildcard is used later: "value cannot be consumed, because it is used later" (P31).

**What the wildcard does not do.** The manual of Mojo says so, and it was tried (P18). Mojo no longer checks that two inputs do not overlap: `f(p[], p[])` with one input for change is accepted. It does not stop a move of the owner, and it proves nothing about a value after its function has returned. So the wildcard is allowed only under the rules of [section 5](#5-rules-for-loans).

**Structs that contain loans.** Mojo refuses a wildcard in a field: "struct fields cannot expose AnyOrigin in their type". So such a struct has a parameter: `origin_r` if it contains loans for reading, `origin_m` if it contains loans for change, both if it has both. All its uses give the wildcards:

    struct Env[origin_r: ImmOrigin, origin_m: MutOrigin]:
        var view: View[Self.origin_r]
        var count: Pointer[Int32, Self.origin_m]

    def run(mut env: Env[ImmUnsafeAnyOrigin, MutUnsafeAnyOrigin]) -> …

All the read origins of the struct share one parameter. All the mutable origins share the other. Follow Field.content and the actual loan representations when parameterizing native types. `Layout.reads` includes references to owners of function or interface values, since each such value carries a read pointer. A scalar loan passed by value needs no origin. A constant kept in the loop uses the same loan forms as other places ([part 2 §11](02-values.md)).

**Releasing a field.** A generated step takes a value with the wildcard origins of its parameter. A field carries the origins of its enclosing struct even when the release takes its value out of one or more mutexes. At the step call, `emit/releases/ending` gives the value those wildcards once, using the type after the takes. A direct method call keeps the field origins.

**Interior origins.** Since 1.3.0 what Mojo's own library lends from inside a value, such as `Span(list)` or `Optional.value()`, has an origin that a change of the value ends. A statement such as `s = "0" + s` is refused. So `emit/slots/operand` takes the new text into a name before it is stored, and loans that stay are made by `runtime/storage/place`.

## 3. Which form a loan gets

Choose the representation from PassingMode and the native type. Read `uses(site)` for each OperationId and ActionId in order. Read and Change address a place, Take and Put transfer storage, Lend passes a right and End belongs to its action alone. A place or slot recipient receives the value there. Callee and Thread transfer it to the call or launch. None has no recipient. Follow each support separately through its projection and retain the parent when needsParent is set.

| Type | Loan for reading | Loan for change |
| --- | --- | --- |
| number, `boolean`, `Index<N>`, a union of only these and `null` | the value | pointer |
| other union | loan of a union ([section 4](#4-loans-that-can-be-missing)) | pointer to the whole union |
| `Slice<T>` | view | view |
| function, interface | the dispatch number, object pointer and any slice count ([part 4](04-functions.md#6-function-values)) | pointer to the variable with the value |
| a loan, such as the content of a variable of the type `borrow<T>` or `mut<T>` | the same loan, for reading | pointer to the variable |
| everything else | pointer | pointer |

| Where the loan is | A pointer of this table is there |
| --- | --- |
| input | a reference: `x: T`, `mut x: T` |
| input for reading of a type that owns an `Atomic` or a `Mutex` in place, including the cell itself | a pointer for reading. The call is `f(lend(place))`. |
| other input for reading of a type of a library or a type that owns a native class in place | a reference that keeps the address. The call is `f(lend(place)[])`. |
| slot that names a place whose way is fixed | nothing: every use is written as the place itself |
| single local binding of a place ([lowering §12](../lowering.md#12-local-references-retain-the-owner-7)) | a native `ref` with its actual origin |
| any other slot, result of a function, field, capture, item of a list | use the storage or result convention for that location |
| behind a function value or an interface value | the pointer in the environment or the object |
| input of a library | what the library declares ([part 6](06-libraries.md#5-forms)) |

**Why a loan of a number is its value.** Nobody can change the place while the loan for reading lives, and a number has no address that a program can see. So the value says the same as the place. Mojo passes numbers and `Optional[Int32]` by value also if an input is declared `x: T`. A pointer to such an input leads into a frame that is gone, and the address checker did not notice it (P18). Here no such pointer is made.

**Cells and library types.** Keep one pointer convention for cell inputs at direct calls, through dispatch and on entry into frames. A loan stored in a field already has that form. A read pointer leaves ordinary fields read-only. Only the cell operations change state (G2). With `pair(m,m)` Mojo 1.3 at O3 splits even two explicit reference inputs into independent values. With pointers the second lock sees the first one and fails. Test this, a containing class, a saved loan and an indirect atomic store at O0 and O3. Other library structs may pass in registers and need an address-preserving reference (P26).

**A slot that names a place.** A temporary gets a loan and keeps it while it is there, so nothing can replace that place. If the way to the place has only fields and an input, the temporary has no variable. `x += 1` is such a loan in core, and `x += 1` in Mojo.

**Reading inputs.** A Copy makes the requested value at that operation. Only a Borrow lends its source in place of supplying an owned value. Bind the address there, before computing later inputs. Widen follows `conversion`.

**A local loan can have its own variable.** For example,

    export function go(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }

    def go(mut a: Int32):
        ref p = a
        p = 5

It never gets a stronger loan than its type has. Bind it after the private handler of any previous check. Assign through the reference. The variable plan excludes slots with multiple defining writes and applies the same choice to captured loop names.

**A loan of a loan.** A place that holds a pointer is read through it, so a loan of `p` for the place that it refers to is the same pointer. Only a loan for change of the variable itself, such as `mut<borrow<T>>` inside an environment, is a pointer to a pointer.

**Function and interface values.** The pointer `Pointer[NoneType, ImmUnsafeAnyOrigin]` hides the concrete type. The caller must keep the object and its loans alive. The selected code recovers the environment or receiver with `known` in `runtime/storage/object`. It uses the prepared capture slot mode or the receiver access of the selected method. P27 checks two environment lifetimes.

## 4. Loans that can be missing

A loan for reading that can be missing is a loan of a union with `null`. Mojo needs a form for the loan of every union, so this section has them all.

**The loan for reading of a union is the union of the loans of its arms.** It has the tag and the loan of the arm that is there, and it does not refer to the stored union:

| Union | Loan for reading |
| --- | --- |
| `int32 \| null` | `Optional[Int32]`, the value |
| `V \| null` | `Optional[Pointer[V, wildcard]]`, 8 bytes |
| `Shape \| null` with an interface, or a function type | `Optional` of its loan |
| Host alternatives under [Lowering §30.1 through §30.3](../lowering.md#301-host-storage-with-native-destruction) | one optional per read form, plus the tag, with the origin of the loan |
| Other `A \| B`, `A \| B \| null`, `A \| int32` | `UnionLoan[wildcard]`: a word and the tag |
| the same with a function type, an interface or a slice as an arm | `WideLoan[wildcard]`: three words and the tag |

    struct UnionLoan[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
        var word: UInt64        # a pointer to the arm, or the bits of a number
        var tag: UInt32

- The tag is that of the arm in the whole program ([part 2](02-values.md#4-absence-and-unions)), and absence is 0 without a meaning of the word. The two structs in `runtime/storage/arm` serve all tagged union loans. Their parameter `r` keeps the owner alive, also if no field uses it (P26).
- **From a stored union**, read the tag and lend that arm in its own form. The tag cannot change while the read loan lives. A loan for change points at the whole union. Lending it for reading follows the same rule.
- **`Widen` of a loan** is nothing between two such unions, or adds words that nobody reads. From a single type or from `V | null` it adds the tag, which is a constant or 0. After a test the destination can be `V | null`: then it is the loan of the arm, or `None` for the tag 0. So the address of the arm stays: two loans of one object are equal, and `x.n.store(5)` on an `Atomic` behind `x: A | B` changes the object itself (P26).
- **After a test for scalar arms**, the destination may store the number and tag by value even though the source is a loan. Take the bits from the first word with the original tag. For a scalar or function beside `null`, take the optional loan of the arm. Only an owned union or a loan already represented by its value has an `open` method.
- **A test** compares the tag. The loan of the selected arm occupies one or more words.
- A field shared by several members belongs to the stored value in each member. The common compiler excludes fields that hold loans from shapes. The target selects the address by the tag and takes its access from the union.
- A record, an array or a slice with a union inside is lent as a whole and never widened. The loan of the union is made when the field or the element is lent.
- A read input of type `A | B` for two record types takes two words. [P26](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) compares it with a reference to the stored union.

    function find(m: Map<string, Row>, k: string): borrow<Row | null, m> { return m.get(k); }

| Source of a `borrow<V \| null>` | Loan |
| --- | --- |
| a place of the type `V` | the pointer |
| a place of the type `V \| null` | the pointer to what is inside if there is something, else `None` |
| a written `null` | `None` |
| `m.get(k)` for a value that needs a loan | `Find` gives an entry number. On a hit, lend the value there. On a miss, give `None`. |

So `f(m.get("a"))` with an input `x: V | null` passes the loan on. After the test `=== null` it is a `borrow<V>`, which is the pointer itself.

`mut<V | null>` is something else: through it `null` can be stored. It is a pointer for change to the whole place, and cannot be widened. A loan for change that can be missing does not exist in the language.

## 5. Rules for loans

The shared compiler checks source loans. Mojo checks the types of the pointers and limits the scope of wildcards. It does not check separation or ownership across those pointers (P18). Each rule below has an owner. No pass infers these decisions again from the generated statements.

| | Rule | Owner | Shown by |
| --- | --- | --- | --- |
| G1 | A loan is made only by a `Borrow` of core or by an operation that lends, with the access that it states. A fixed place or a local reference retains its origin. An input may lend its address only when passed by address. No lowering may erase the origin of a local alias. | `emit/frame/frame`, `emit/slots/operand`, `emit/operations/call`, `emit/values/shared`. `emit/adapters/apply` checks the address argument. No name for a cast stands in `tree/intrinsic`. | structure |
| G2 | Pass on equal or weaker access. Limit `lendstate` by signature to Atomic and Mutex storage. A general cast with two known callers is insufficient. | runtime and shared-value emitter | refuse `lendstate(UInt32(1))` |
| G3 | Respect shared placement at each cut. Keep native claims on every intervening exit. | checked operations and actions | `a+b` before a later mutation |
| G4 | Keep each granted right through its required interval. Bind the actual projections at the call. Never form new pairs of potential sources. | ordered operands, support, checked access and nesting | a branch swapping two writers preserves `swap(p[],q[])` for either order |
| G5 | Prepare receiver and actuals once before choosing direct, known, closure, interface or foreign syntax. When Mojo would lend the whole base twice, separate the granted projections. | `emit/operations/call` for every path | `swap(row[i],row[j])` becomes `swap(p[],q[])` after checks and both lends |
| G6 | Preserve each saved place, evaluated index and supporting right through its last dependent use. | shared part 0, Verified bodies and `emit/slots/home` | suspend a call between two arguments |
| G7 | Function and interface values carry a read pointer. Only the runtime recovers the object of the selected type. | `emit/types/dispatch` selects the case and `runtime/storage/object` recovers its environment. | structure and programs, `foreign` |

**A consuming round.** The producer lends the callback only during the call. Its context must stay in a native call origin. A thin bridge reads the closure through `Pointer[NoneType, ImmUnsafeAnyOrigin]` and casts back to the exact closure type. The closure captures changes by mutable reference. Do not use an untracked address to communicate mutations. The loop is a separate mutable input. The callback cannot retain either input. Use existing tracked homes for any outer owner that the round can empty. At a split RunEnd keep the pending transfer, presence bits and exact departure in the caller. Part 5 §7 specifies when to deliver the result of close.

**What replaces each check that Mojo cannot make.** A source error stops verification. A contradiction in a checked program or in an address argument stops emission. Runtime primitives below are trusted implementations of the indicated operations. Their tests exercise the contract on Mojo. A test alone does not establish it.

Use shared LoanFlow, LoanSources, support and crossing facts. A stopped edge limits storage propagation only. Keep each backing through its inclusive last use and `until`, including actions. G6 saves the required homes across waits. G7 keeps a stable local or block through end (part 4).

The bounds of these guarantees matter. Mojo cannot validate an arbitrary unsafe implementation of a native declaration. Nor does the shared compiler prove the implementation of the runtime primitives. The declaration and the runtime must obey the contracts above. A failure of any row blocks a release.

**Order in G3.** The shared compiler proves that a live loan survives each access in core order. In `let p: mut<A> = a; p = new A(5); return p.n;`, replacement through the mutable loan is valid.

The shared applications `lent` and `holes` run with `-O0`, `-O3` and the [host memory check](08-tests.md#memory-checks). Each run must match its expected output.

## 6. Moves, stores and exchange

| Operation | Output |
| --- | --- |
| `Move` of an owned variable | `x^`, or `x` for a scalar, scalar union, absence, function or interface value. A module constant and a loan cannot supply an owner. |
| `Move` out of a field, an element or a block | `x.field^` if Mojo follows it, else `takefrom(place)` of the runtime |
| `Write` with first storage or a hole | initialize once at Install. Use assignment in tracked storage, `fillplace` in untracked memory |
| `Write` with an old owner | keep the incoming value separately, follow the old action then Install, including on the checked failure tail. For `x = f(x)` follow a native input reference back to its place, including a selected arm. Materialize the result before assignment when the call reads the destination. Mojo cannot construct into storage still in use |
| `Write` | `replaced(start)` selects FirstStore, Occupied(parts) or a Conditional flag branch at Replace. Apply only that route. |
| `replace(place, value)` | `exchangeplace` of the runtime: the old value is the result |
| `exchange(i, j)` | [part 2](02-values.md#6-lists-and-slices) |

A place that was moved out and is filled again is followed by Mojo for variables and fields. For a place behind a pointer, `Program` proves that it is filled again before anybody reads it.

## 7. Releases

For fixed arrays release element count minus one minus j for j from zero up to but excluding count. Continue after a failing release and keep the last error.

**Storage and destruction.** Read Finish, Visible, Contains loan and the two failure marks from `Selection.contents`. Propagate only extra native storage needs along its owned edges.

| Case | Form | Example |
| --- | --- | --- |
| No disposal or support | ordinary value | `const n=1` becomes `var n=1` |
| Plain, fully tracked and with all dependent uses visible to Mojo | ordinary native destruction | `return s.byteCount` reads s before automatic disposal |
| Native cleanup or backing must last to an explicit point | actual consuming use at that point | `use(view)` precedes `endvalue(backing^)` |
| Observable strong end | consuming use at its action, even for a scalar payload | `w.upgrade()` before `endvalue(x^)` |
| Hook, fallible work, owned dispatch, guard, task or sequence | explicit generated call at the checked action | `using g=m.lock()` ends with an unlock |
| Recursive native work | traversal in section 9 | `move(root)` transfers the entire obligation |

A hidden pointer can outlive Mojo’s last visible read. Keep stable backing and consume it at the projected action. Never infer weak observers or drop visibility locally.

**A type is planned as a whole.** Follow Cleanup for every owned function and interface, even for an empty environment. A known nonthrowing environment can end directly. Otherwise the number in the value selects the release ([part 4](04-functions.md#6-function-values)). An owned interface owns its object. A loan copies the dispatch fields and carries no obligation to release the object.

Mojo checks consumption of `not Deinitable` structs on every path (P1). A diagnostic indicates a compiler defect. Dispatch descriptors copy their fields. Their ends and those of manual storage rely on the plan.

**Calls.** `save(load(),parse())` leaves the first owner with the caller until the invocation cut. A failed parse takes its cleanup edge. Once save takes it, even a failed save has no caller end for this owner. Retain any borrowed carrier until after the call and through its error cleanup.

**Private handlers.** [Lowering §17](../lowering.md#17-declarations-at-a-private-handler-6) assigns declarations to the enclosing block before their initializers are written. Preserve this split through native error translation inside an operation handler. A nested source block owns its own locals.

**Writing work.** Translate the action itself. For `const tx=open(); return write(tx,items)` with the same infallible end on both exits the result is

    def save(items: List[Int32]) raises Failure -> Int32:
        var tx = Tx(1)
        var count: Int32
        try:
            count = write(tx, items)
        except failure:
            tx^.release()
            raise failure^
        tx^.release()
        return count

- Call shared `project(body,retained)` with the types, places, remaining sets or actions needing native work. Use its protected regions including explicit exits, even empty. Emit cases by complete answer. Use projected work and possible failures at the original action ids. Never select by work alone. Omitted work keeps changes and destination. Even a silent Lose consumes its claim.
- Follow `answer` on the full Start. If one operation runs for several callers, select by the saved waiting id and closing id. For example, in `try { if (b) return a; return c; } finally { return; }` each arm ends its own displaced result. Impossible emits nothing. For Possible follow first and then through all resumes. Use exits for scope intervals. Bind waiting and closing links and apply arrival at the destination.
- RunEnd uses Always directly, ByFlag reads the given bit, IfReady tests and clears the actual item home (part 5). Clear consumed duties before calling an end. Select is a native conditional with a shared continuation. Install writes the held input. Lose consumes a pending owner, relinquishes a loan or does nothing for Void.
- EndRemaining uses Whole with the designated end, Fields with the given positions, Range with the detached interval or Unclaimed with the UnpackList partition. Use a backwards cursor for ReverseAcquisition, ReverseDeclaration or DescendingIndex as specified in shared part 0, EndRemaining. Advance before each end and retain the last error. Complete the pending map installation even on failure.
- A failing action enters its FailedEnd with the current links and new error. It never returns to the success suffix.
- For `try { x=f() } catch { read(x) }` leave x intact if f fails. Once the incoming owner exists, consume old x as required. Install once on success or the designated failed cleanup. When project leaves disposal to native assignment, use assignment even through a reference or a field so Mojo ends the previous storage. After an explicit end, fill the empty place with `fillplace(address,next^)` or reinitialize the moved variable. Enter the catch with the installed value after the latter.

- The choice belongs to the projection of the old end, including any retention for native storage. A destructor on the field type alone cannot choose it. A retained old end uses the held input at Install. Never combine native assignment with a later take from that address.

**Flags and storage.** Initialize projected flags in order on each scope entry, including restarts. Apply `changes` at Start and Action in projected order. Guards see their incoming values. Save retained bits across pauses. The guard of RunEnd controls its place. EndRemaining names the live parts. Read the actual tag of a union. Use Frame.live for saved supports and indices. A producer closes its held inputs at Start.closed or its current frame at the saved close start.

A native catch can see both a failure before a transfer and a bypass after it. When Mojo cannot prove which occupants remain, reserve manual storage for those consumed by the bypass, including any displaced result. This applies to close as well as return, including an end resumed after a finalizer in a consuming entry. Only the checked guards authorize an end.

Use a variable when Mojo proves initialization and consumption on every path. Use `Keep` for a whole value needing optional storage with safe automatic destruction. Empty it on a required take. Use `Space` for holes, manual destruction or a join that neither form can track. Move Space only empty. Its destructor cannot discharge a claim. Initialize only empty bytes, take only present parts, finish or transfer every part before forgetting storage. A plain Release is exactly Storage. Preserve its native work. A NoEnd value such as text or an implicit copy of a nullable native handle uses a self-releasing local or Keep. A tag test never creates an end. Replace occupied, automatically destructible storage by assignment when no projected end took its contents. A manual union proved to be on an arm with no work, such as null in an optional with a planned release, has no implicit destructor. Initialize that place directly when the checked path owes no old end. Use such cells for fields until whole construction or consume them as part of their checked aggregate partition. Never invent an end for an implicit copy. No independent occupancy analysis.

**Construction.** Use the shared receiver and complete-run proof (part 24, State). Group only proved runs. Otherwise emit each operation on `out self` or assemble in `Space` when Mojo cannot track the fields.

For `if(c){this.a=f(); this.b=g()}else{this.b=g(); this.a=f()}` let a subsequent check fail before the required d arrives. Both a and b are present. Execute the supplied Select on order, for example `if b_newer: ...`. The true arm ends b then a. The other ends a then b. No hook runs here. If b fails first, its FailedEnd selects the remaining a. If a also fails, report a. Never append the success suffix a second time. After the last required field arrives, a later failure follows the whole-object route instead.

Failure of `third()` before Replace leaves `this.a` intact. Use the supplied Install changes and Select tails.

In `if(test) this.a=first(); this.b=second(); this.a=third()`, with d still absent, the conditional Replace distinguishes the two arrivals. Occupied replacement preserves the old position through detachment. The failed old end still leads through Install with this position. FirstStore gives a new position, as does a permitted refill after an actual take. For a failing check emit the supplied comparison, `if b_newer: ...`. If test was true, end b then new a. Otherwise end new a then b. Never use the empty instant before Install to choose the rank.

**A part that is moved out.** Mojo lets a field leave a variable only if the field gets a new value before the variable ends ("destroyed out of the middle of a value"). So a variable from which a part is moved out is a `Space`: `takefrom(x.at().a)` moves the part out, and the plan names the other parts, also those without a hook. A union whose arm is moved out is empty as a whole and stays a variable.

**Jumps across loops.** For a break or continue to an outer loop Mojo
tests a flag after each intervening loop. Mojo cannot correlate that
flag with the state of an owner on the ordinary path behind the loop.
For scopes left by the verified jump use `Space` for owners consumed
there or moved or written in the intervening loop, including a field
move followed by a refill. A direct exit alone needs no such storage.

**A failing release on a jump.** Follow the FailedEnd of the actual
action. Stop at the supplied handler or finalizer with all the owners
that still belong to it. Run Lose only for a displaced result. A
finalizer can resume or replace the waiting jump. Never repeat an end.

**Inputs in a `Space`.** At entry, `emit/slots/store` transfers each such parameter to its slot.

**A call with no normal return.** Keep any owner still present on a possible failure. Use manual storage only when native checking requires a consume on an impossible continuation. Never insert an end before the call to silence that check.

**The store after a release.** Use `fillplace(a, b)` behind a loan or in an empty field whose lifetime Mojo does not track. Assignment there would try to end the previous value again. Mojo can follow a local variable or a direct field of `out self`. Use assignment there after the previous value has been consumed.

**EndKind.** NoEnd has no Release. Storage disposes native bytes, explicitly when hidden loans or manual storage require it. Cleanup calls the optional hook once with its sole Change receiver and void result and consumes the supplied parts in their given order even after error. FieldPart addresses its position. ArmPart tests the tag. ElementsPart invokes the collection cursor. PayloadPart follows the owned payload. Never reverse the ordered run. Use the specialized native end for a task, producer, guard or dispatch value. `end(slot)` and `end(place)` give a FunctionEnd when proved. With closure use its known nonthrowing environment end. Without closure there is no environment. A null supplier retains the full effect. Use the release loop answer of part 1 §3.

A type used only for layout does not acquire a release routine. Require a consuming demand before emitting one. Consume the whole at its checked point only when its native destructor preserves all observable ends. The published ClassForm.category of Owner identifies a platform owner. It can read its loans and perform observable work. Its own end cannot fail under shared part 14. A violating provider has broken its contract. For a fallible sibling continue the ordered run and propagate the last failure under §8. Its native destructor ends that one opaque value. Shared part 0 §7 forbids hooks on external classes. For a program class HeldTicket wrapping native Ticket, run the hook on HeldTicket, then end the field once even if the hook failed. In a Tsonic aggregate, propagate the need for ordered destruction through owned edges of TypeContents. A value or handle needing only automatic storage does not impose this order. Read visibility of the last strong owner from shared. Do not search the type table for weak handles. When taking a record apart, passing a register-sized member by value does not consume its container. Discharge the remaining shell once without ending a transferred part.

## 8. Releases that fail

**One run.** Generate each action once per execution. A fallible action whose continuation still has work needs a narrow native handler. Its failure successor may differ from its success suffix. Share code only where the checked continuations agree. A direct raise is valid only for an immediate escape with nothing left to do. For `throw e` followed by a fallible b and an infallible a on both routes, write

    except failure:
        var pending: Failure = failure^
        try:
            b^.release()
        except next:
            pending = next^
        a^.release()                   # cannot fail
        raise pending^

**Sharing a suffix.** For a straight run of ends, compare the first remaining action on each failed edge with the next action on success, including absence. Share only when these identities agree and all failures have the same destination, error home and waiting and closing contexts. Emit that suffix once. On a failure retain the latest error while the remaining ends run. Apply the common handler bypass and finalizer transfer once, only if an error remains. For a different continuation follow its own checked route. Never move Install or Lose past a failing end.

Mojo generates the body of a native `finally` for both outcomes. No planned run nests its tail there. A single fixed action such as filling a place or freeing a block can still use `finally`. A source finalizer is emitted once with the waiting exits of [part 4](04-functions.md). Frame dispatch selects a single close function. The loop over release steps and the runtime loops over elements keep the last failure in the same way.

## 9. Deep structures

A shared block breaks the cycle in the size of its owner. A recursive payload in this block has exactly the layout of [part 2](02-values.md#9-shared-weak-atomic-and-mutex). Its release still belongs to the group of the recursive type. A weak handle releases only its count.

The release of recursive data uses a list of continuations instead of a native call stack that grows with depth. Memory limits still apply. The order, number of releases and errors are those of nested calls.

**Which types.** Take recursive groups from shared TypeContents, including plain ends. Use iterative steps for cyclic groups with retained work.

**The form.** `layout/step` gives each type of a group a number. `emit/releases/step` writes for each used type a step function into `tsonic_types`, and one function that calls the step with a number. The current address, step and part are fields of `Releases`. Ordinarily a release starts with the address of its value, its step number and part zero. The list of continuations starts empty and needs storage only when a step adds work. The same loop runs the initial step and every continuation. After success or failure, `advance` frees any pending blocks at the top and loads the next step if there is one. It does the work of one part. If this part is of the same group, it puts an entry into the list instead of calling:

**Entry from outside the traversal.** An empty unboxed optional ends immediately. A full one passes its value to the inner release after emptying the optional. A container whose payload already has a direct release uses the same runtime call as its step. For a `Shared` with a stepped payload, `startshared` consumes the owner and decrements the strong count once. Test the previous local count or the result of atomic acquire-release subtraction as selected in part 2 §9. Only the last owner constructs `Releases`, starting at the payload and its step with the weak-count decrement underneath. The runner finishes the payload even on failure before giving up that weak count. Inside an existing traversal the steps keep using its continuations.

    def step_1(mut releases: Releases) raises Failure:           # Node
        ref place = placeat[Node](releases.at)
        if releases.part == 0:
            releases.again(1)                      # what comes after the hook, also if the hook fails
            close(place)
        else:
            _ = takefrom(place.name)
            releases.into(addressof(place.next), 2)  # 2 is the number of `Node | null`

    def runsteps(mut releases: Releases) raises Failure:
        while True:
            try:
                if releases.step == 1:
                    step_1(releases)
                else:
                    step_2(releases)
            except failure:
                releases.fail(failure^)
            if not releases.advance():
                break
        releases.finish()                          # the last error goes on

    def release_1(var value: Node) raises Failure:
        var releases = Releases(addressof(value), 1)
        try:
            runsteps(releases)
        finally:
            forget(value^)

- **Order.** The entry for the rest of a value is under the entries of the active part. So a part is complete before the next one begins, and a block is freed after what is in it. That is the order of nested calls.
- Use the existing UInt32 part for lists and maps. Zero enters the container. Before visiting a live row save its one-based index. This fits because list length and map rows including gaps cannot exceed UInt32.max. Resume strictly below it. End the saved map key on resumption, even when the child failed. A direct drain likewise keeps the key until the value has ended. Arrays traverse backwards.
- For stepped clear exchange the collection for an empty one with the same reserved capacity. For a list reserve its buffer size. For a map reserve its key, value, hash and index capacities. Run the existing release steps on the displaced owner. A failed child cannot undo the exchange. This costs one replacement collection per clear. Refill to the prior length requires no growth. Check both outcomes, nested keys and a gap.
- A continuation holds the native address, step number and cursor. Peak storage depends on remaining fields and blocks.
- **A part with no step number** ends by a call, as everywhere else. A release that a hook starts comes from outside of the group and has a list of its own.
- **A container in a container**, such as a list of lists of values with a hook, has numbers and steps too, also outside of a group. A container whose element can end by a direct call to `release` uses the runtime helper unless it needs steps.
- **A container of native owners.** For `[new Meter(101), new Meter(102)]` the list must end 102 before 101. Mojo's automatic list destruction can go forwards. Use the ordered traversal with a consuming native end per owner when the element lacks a release method. Preserve the order through nested containers and fields. For example `new Shared<Channel>(new Channel())` followed by `weak()` can require a step for Channel even when its two ports use only native destructors. The direct method test in `layout/step` requires a planned end and a demanded method, also for a generated struct. Numbering a container never skips this test on its payload. A handle such as Key in part 6 §7 still allows automatic storage.
- **A container of values whose release needs the loop**, such as a list of tasks, has numbers and steps in the same way, so the runtime has no second form of its functions. The step of a type that needs the loop has it as a second input: `step_3(mut releases: Releases, mut loop: Loop)`. `runsteps(releases)` calls the steps without it, and `runlooped(releases, loop)` calls all of them. The step of a task is `takefrom(place).release(loop)`.
- **A task or sequence** has the same release call with the loop whether taken from a step or directly. The generated step and a direct call both require the loop.
- **An environment** ends captures in reverse build order. If any sibling needs traversal, schedule every sibling that does work in that traversal. Push in reverse execution order. If all are direct, run them in execution order with the same failure handling. For `move(()=>f(a,b))` captured in that order, `b^.release()` precedes `a^.release()` even if b fails. End storage last. Free only a separate block.
- **A type with a number gives one to every container of it**, because the functions of the runtime call `release`, which it does not have. This rule and the one for environments can each lead to the other, so `layout/step` repeats both until nothing changes.
- A shortening call saves the interval for EndRemaining. Emit steps at the checked action, including on an error path. A helper must never end those elements a second time.
- **Numbers and not addresses.** Mojo 1.3.0 refuses a function whose address is needed to build the function itself, on any way through other functions ("function instantiation in parameter domain that recursively requires itself", P31). Direct calls in a circle are allowed. So a step is named by a number, like a function value of the program ([part 4](04-functions.md#6-function-values)).
- **Closing a chain of tasks** follows the frame links of [part 5](05-tasks-and-threads.md#6-closing). Call each active body at its own close point. The data traversal does not run a second request scheduler.

## 10. What the platform releases by itself

- Automatic destruction is sufficient only in the first two cases of section 7. A descriptor's native destructor can also run at an explicit consuming use. Distinguish this from trusting its implicit timing.
- Structs of the automatic group: by the destructor that Mojo makes for their fields.
- The plan ends everything else. Mojo has no collector.

## 11. Tests

| Proof | Group |
| --- | --- |
| only the five files in G1 refer to `runtimeLend`, `runtimeLendmut` or `runtimeLendstate`. `tree/intrinsic` has no name for a cast or an untracked origin | structure |
| called cases for loans in locals, results, fields and unions (sections 2 to 6), closures made in a round of a loop, the order of releases on every way out, errors of releases. Apply the [host memory check](08-tests.md#memory-checks) and require zero live blocks | cases: `loans`, `closures`, `failure`, `unions` |
| a loan of a temporary that leaves its block, and a field that gets a value after its value was moved out | programs: `lent`, `holes` |
| owners of a library in a local, a list and a class, whose last use is before the end of their scope | command |
| a weak owner that sees the end of the last owner, while loans of other values are in use | programs: `weak` |
| 300,000 values inside each other: through the last part and the first, a list, a map, a union, an interface value, an environment and a `Shared` | programs: `deep` |
| `if(c) take(move(x))`, two guards where the first writes the second's input, empty finalizer, and replacement with a failing hook | inspect state and action trace on success, failure and close |
| `const w=x.weak()` then upgrade, a native backing with only wildcard users and mixed captures under dynamic dispatch | compare order and last failure at both optimization levels |

### Recursive owners held by the traversal

[Lowering §30.4](../lowering.md#304-recursive-owners-with-inline-fields)
uses the shared recursive group as the unit of selection. For a group
which can transfer all pending values, enter the typed traversal once
with the root. Each step removes a value from its typed stack and
moves its children into their own stacks. Preserve reverse field order.
Pass the corresponding loop through to each hook. The work stacks have
no pending owners on return. Keep failures, outstanding loans and
work from an enclosing traversal outside this selection until their
continuations can be represented with their owners.
