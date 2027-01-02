# 3. Loans and releases

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

Use the checked program and writer interface for rights, actions and storage permissions.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan`, `layout/layout`, `emit/types/typing` | the form of a loan, the origin parameters and the input convention | whether a loan is allowed |
| `layout/release` | whether Mojo may release a type by itself | the order of releases, which is in `Program` |
| `emit/expressions/places` | select, observe and save a location under the supplied access | the rights themselves |
| `emit/statements/stores` | replacement and installation | deciding which occupant an end takes |
| `emit/slots/moved` | whether Mojo follows a place, and moves out of it | |
| `emit/slots/split` | takes a record apart before one of its fields leaves for good | |
| The checked program and writer interface | control, uses, supports, flags and saved places | native layout |
| `emit/frame/bindings` | choose a local, stable home, typed cell or frame field for each binding | lifetime, sharing, partial or conditional initialization |
| `emit/statements/statement` | declare at the selected scope and place the source handler | moving an observation to another child |
| `layout/step` | compile-time step identities ([section 9](#9-deep-structures)) | |
| `emit/cleanup/entries` | project once after storage, enter the supplied route | computing a route |
| `emit/cleanup/ordered`, `emit/cleanup/entries` | emit a suffix or explicit shared joins | classifying the plan |
| `emit/cleanup/ends`, `emit/releases/ending` | explicit consumption and native release declarations | end order |
| `emit/types/struct`, `emit/types/dispatch` and `emit/releases/step` | release methods for records and classes, dispatch values and typed release steps | |
| `emit/frame/events` | exact event and context | computing effects |
| `runtime/storage/place` | the functions that make a loan, and those that take from a place that Mojo does not follow | |

## 2. The forms of a loan

**Homes and paths.** Bind Signature parameters and captures to their selected bindings. Choose local, frame or stable storage for each named or generated binding. Read a place from Location.root and its ordered path. FieldPath uses the closed field position, SharedField its actual member, SavedIndex the given constant or saved index, ArmPath the selected arm and Deref the held loan. Never repeat a check or index expression to spell a later read.

Use only a permitted origin conversion. A read view of a mutable span has read access. Retain the actual backing through every use of a stored loan or partly moved object. State the lifetime, active arm or initialized range beside any operation relying on it.

| Form | Mojo | Reads | Changes |
| --- | --- | --- | --- |
| value | the type itself | the value | no |
| reference | an input `x: T` | the place | no |
| reference for change | an input `mut x: T` | the place | yes |
| reference that keeps the address | a `ref` input tied to its backing | the place | only with change access |
| pointer | `Pointer[T, r]` with the actual read origin r | `p[]` | no |
| pointer for change | `Pointer[T, m]` with the actual mutable origin m | `p[]` | yes |
| view of a slice | `Span[T, o]` with the selected element origin o | elements | as its origin says |
| loan of a union | `Optional` of the loan of the arm, or a tag with the loan of the arm ([section 4](#4-loans-that-can-be-missing)) | after a test | no |

**Origins and separation.** Use `ref`, `Pointer(to=place)` or a span tied to the actual owner. Project a field, optional payload or recursive box from that owner. Keep the owner through its last dependent use, including a hidden use at release. An origin that suppresses checking neither proves separation (P18 accepted two conflicting inputs) nor preserves the owner. It can also prevent an unrelated move (P31). Do not introduce one for an ordinary loan.

**Runtime projections.** A helper borrowing storage takes its origin from that argument. A field, active arm, aligned packed place, slot or box projection keeps the origin and the access of its containing place. A list or array view keeps its container alive. A read conversion restricts the carried element origin to read access. An atomic or interior operation can change access only with its existing grant and keeps the cell lifetime. A dispatch pointer retains the receiver origin through erasure and recovery. An absent receiver has a static, never dereferenced address. A newly allocated receiver block has its own address until its consuming step frees it. A release stack carries an address only until the selected step ends its place.

**The origin of a result.** Shared gives the binding of each result: the inputs it reads from, the path, and whether the input carries the loan itself. Write exactly that origin. A result that reads from an input has `origin_of(input)`, from the receiver `origin_of(self)`, from several inputs `origin_of(a, b)`. A loan that the input carries keeps its own origin, `Self.origin_r` or `input.origin`. Add the change access of the binding. A constant with storage for the whole process has the static origin.

An owned result can itself contain a read. Use the result binding for the retained read in the signature, in a choice that supplies that result, and in the fields of a returned record. An empty alternative contributes no additional owner. An input passed on intact retains its own distinct parameters.

    def row(self, key: String) raises Failure -> Pointer[Message, origin_of(self)]:
        return within(self, self.rows[position])

    struct Holder[origin_r: ImmOrigin](Movable):
        var message: Pointer[Message, Self.origin_r]
        def __init__(out self, ref[Self.origin_r] message: Message):
            self.message = Pointer(to=message)

Mojo 1.3.0 gives an element of a list and the content of an optional an interior origin of its own and does not widen it to the origin of the owner. `within(owner, place)` of the runtime states this one step for a read. At a change return use `withinmut[origin_of(rows)](rows[i])`. Only the projection is a runtime argument, so there is no other mutable access to its owner. Its condition is the binding that shared proved, so use neither for anything that the binding does not name. When the returned place starts at a local that holds a loan, such as `row.value` after `ref row = …`, take the owner from the result binding. It must name exactly one input, and a change return needs exclusive access to it. A local that owns its value supplies no owner.

For `within` and `withintext`, accept a projection that starts at the proven owner or shorten a proven static alternative to that owner’s lifetime. Require positive evidence from the selected module constant or escaping literal. A type alone cannot establish static storage. The static case never applies to `withinmut`.

A constructor ties each directly retained source reference to the corresponding origin on Self. Bind a stored text view through its StringSpan parameter. Infer the class origins at construction, at initialized local storage and on entry to a routine or release hook. The constructor’s result path describes a field. For an owned interface input whose constructor has an empty result binding, shared rejects any argument that carries a loan. Only this proof permits the containing value to use a static read origin for that input. An input with a retained loan keeps its own origin. A later method that borrows from the receiver keeps the receiver loan unless its own result binding explicitly carries an origin.

A caller repeats no origin that Mojo can infer: `var holder = Holder(rows[0])`, `ref message = table.row(key)[]`. For a read text result, keep a StringSpan. A string owns the bytes at an interior origin. At return, including a branch of the returned choice, `withintext(owner, text)` carries the same immutable UTF-8 bytes at the proven owner origin. It neither copies nor revalidates them. A span already carried by an input retains its own origin. A local that several branches fill names the origin of its owner, `Pointer[Message, ImmOrigin(origin_of(rows))]`.

Do not write `ImmUnsafeAnyOrigin` or `MutUnsafeAnyOrigin` for a program loan. In Mojo 1.3.0 a String read through such a pointer can convert to a view with a static origin, which loses the owner. A descriptor keeps the origin of its receiver. The stored thin function quantifies that origin, for example `def[O: ImmOrigin](Pointer[NoneType, O]) thin -> Pointer[String, O]`. Give independent inputs independent origins and preserve equalities required by the result binding. Erasing the receiver type to NoneType requires a descriptor made together with the method for that same receiver type.

A read of a selected place stays a loan across the evaluation of a later operand, including an index that requires its own statement. Preserve the native address before the later statements. A choice of two loans still supplies a loan, even if the whole choice has no address of its own. When the shared binding proves `lendInitial`, both an implicit copy and an already selected read can initialize a stable native reference. Keep the author's binding. For a borrowed union retain the native read carrier at that binding and use its payload representation on each projection, test and subsequent delivery. Where the binding cannot retain the loan, materialize the owned value at this boundary.

When a native receiver feeds a pointer field to a wider union, first resolve the pointer to the selected loan type. The optional constructor cannot both change the pointer origin and wrap the result. At an owned delivery materialize the selected payload exactly once, using the loan carrier for an optional or a tagged arm.

For two granted elements of the same collection retain the one backing and the two evaluated indices. Follow [part 4 §5](04-functions.md#two-changes-in-a-call) for direct and indirect calls. Use `swap_elements` for an exchange after both checks. Restore a temporarily detached element on each exit before the caller can observe the collection. This requires proof that the places differ and that no moved element has a stable address requirement, remaining alias or escaping right. Other projections retain their original backing.

For suspension or a loan returned by a producer keep the actual owner and selection of [part 3A](03a-projections.md). Do not repeat a call, visible bound or test to rediscover that selection.

**A struct with two or more loans for change.** Mojo treats two inputs with one mutable origin as one place and refuses them in one call. So each stored loan for change has an origin parameter of its own. They stand in the order of the fields: first the origin of the loan itself, then those of the type behind it. Each takes the name of its field, `table_origin`, with the names of the enclosing fields in front if two would be equal.

    struct Facts[origin_r: ImmOrigin, table_origin: Origin, index_origin: Origin]:
        var table: Pointer[Table, Self.table_origin]
        var index: Pointer[Index, Self.index_origin]

`layout/changes.ts` owns their number, their names and the position that each field and union arm has in them. Two origins are joined only where the values meet: the elements of a list, the same position of the arms of a union, and a recursive group, which repeats its finite positions once. A function value has one. Loans for reading stay joined in `origin_r`. An input leaves the parameters open, `facts: Facts[...]`, and Mojo infers them. A part of `self` passes on as it is, without `rebind`. An erased origin stays in three places: the word of an opaque interface value, the captures of a function value, and a frame that outlives its call.

**A loan of a class parameter.** Keep each supplied type argument in the closed constructor. Only loans inside that argument introduce origin parameters for it. If a field lends the argument for change, its storage pointer uses the same change position as the field in the record header. The same projection applies to constructor results, writable inputs, shared views and inferred signatures. For example, both `Walk<Query>` and `Walk<Unasked>` borrow their question at `question_origin`. Only `Query` carries a further loan of its own. The pointer to the question repeats the argument with any such inner origins intact.

A type argument takes its origins from the value that carries it. The receiver supplies them only where it stores that argument. If a class carries no value or loan of an argument, its empty origin positions on the receiver place no restriction on an actual argument supplied to a method. Bind that argument at the method from its input, preserving the constraints of the class parameter and the actual origins of the value.

For a routine input, follow the supplied record arguments in declaration order. A write through a nested loan requires a distinct mutable origin for that position. A shared view takes the immutable origin of the corresponding member of the actual argument, for example `walk.Q.hit_origin`. Use the same projected argument wherever that parameter occurs in the signature, including its storage pointer. Only the finite argument list is traversed. A recursive field uses its record's declared positions without expanding its fields again.

**Reading an object that contains mutable loans.** A record with such a field, even inside another field, admits either mutability for that position (`Origin`). The constructor takes the address at its actual origin with `Pointer(to=place)`. An input that can write through these positions requires `MutOrigin` for each. A shared input takes a reference to the same record with the same arguments and lifetimes, with mutable positions viewed as immutable. For example, `Positions` holds mutable loans of a header and a report, and the header itself holds a loan of the names.

    def more[h: MutOrigin, n: MutOrigin, r: MutOrigin](mut at: Positions[h, n, r]):
        at.headers[].names[].count += 1

    ref found = rules(at.headers[])[]
    ref atRead = rebind[Positions[ImmOrigin(origin_of(at.headers_origin)),
                                  ImmOrigin(origin_of(at.headers_names_origin)),
                                  ImmOrigin(origin_of(at.reports_origin))]](at)
    return warn(atRead, found)

The loans of the names can overlap for reading. Mojo refuses a write through `atRead`. Bind a repeated read of one stable argument once in its suite. Evaluate a nontrivial argument just once at its original position. Never reuse the reference across a replacement of the owner. A type without mutable loans passes unchanged. A read preserves existing immutable origins. Neither a copy of the record nor a cast to an unknown origin is needed.

**Constructing with write access.** If a routine writes a place or supplies it as a mutable argument, its signature must prove that access. This also holds in a constructor before the loan enters the object. For example, `Outer` can first lend two rows to a resolver that changes them and then keep both loans.

    def __init__[a: MutOrigin, b: MutOrigin](out self: Outer[a, b],
                                            ref[a] declared: Rows, ref[b] reports: Rows):
        ...

Use the same selected places and input modes for constructors and other routines. A constructor that simply stores a loan can keep `ref[Self.declared_origin]`. An input with an existing read origin keeps its exact lifetime in a shared argument, for example `ImmOrigin(origin_of(value.origin_r))`.

**Constructing a union.** A union with two or more alternatives that carry a mutable origin has a constructor for each alternative taking just its payload and the existing `Which[tag]` argument. Mojo counts even an empty optional as lending the origins of its type at a call. Initialize absent fields to `None` inside the constructor. Other field unions retain their fieldwise constructor.

Mojo infers the occupied positions from the type of the active payload. An unoccupied mutable position has `EmptyChange`, the empty set of origins. Its one definition takes `origin_of()` without arguments and changes only the mutability of this empty set. No storage is reachable through it. A read view carries the interior origin of each payload and the same mutable positions as the owner.

**Interface subjects.** A local read interface that keeps typed pointers to its receivers gets the positions of the complete set of subjects published by shared. A single subject retains its own positions. Several subjects share positions in order, as alternatives do. The widest subject determines the width. If any subject can change a position, that position is mutable. The loan of the receiver itself stays a read. Only the active subject contributes origins to a value. Missing mutable positions are empty. The selected set and the access of every required method determine whether an interface keeps typed receivers. A first use cannot decide this.

**A borrowed result.** Name only the positions reached by the selected path from the input to the result. Retain the whole input where shared publishes no path. Never infer the path from a parameter name or field order. A result drawn from a field can use its own origin only if every reachable return has the same published input and field path.

**A nested constructor.** In `Course(first, second)`, the declaration of `inner: origins<Inner, first | second>` allows both inputs at both places. The store `this.inner = new Inner(first, second)` passes the first input to the parameter that supplies `inner.first`, and the second to the one that supplies `inner.second`. Each input takes that place's origin. Follow the selected stores, actual inputs and result bindings of the called constructor together. Every reachable store to the field, including stores in branches and loops, must agree. Use only a completed answer from a nested constructor. A cycle, conflicting answers or missing evidence retains every possible origin at the affected places. Count these conservative results. Mojo owns this projection of shared facts while it is the only consumer. If a second target needs it, shared owns the answer.

**A recursive field.** An input that supplies an origin already supplied by another input has its own origin parameter. Join the suppliers by position on the result, preserving each lifetime. An empty list supplies no loan. When only the constructor fixes its element type, infer that type from the constructor. If several inputs determine the field, use its joined positions.

**A constructor names only origins that its struct has.** `Escapes(course)` that keeps one loan for reading of a `Course` takes `course: Course[Self.origin_r, _]`. A view of a union that the object keeps comes as a value, so its input has the type with the origins of the object and no `ref`: `form: FormRead[Self.origin_r, Self.origin_m]`.

**A loan through a field names the field.** The object `Walk(names, self.inputs)` has the origin `origin_of(names, self.inputs)` and not `origin_of(names, self)`. Another field of the same object can change while the loan lives: `walk.follow(self.work)`.

**One definition, one form of a union input.** A generic routine takes a whole union only if each of its applications gets a whole union. Otherwise all of them take the view.

**Where a loan ends in the caller.** Mojo keeps every value in scope alive up to the last use of a value with an erased origin (`MutUnsafeAnyOrigin`). A loan in a variable then still counts as used when its owner moves, and Mojo refuses `name^`. So a loan that the program reads only once gets no variable:

| Case | Form |
| --- | --- |
| loan for an optional input | The input is `var member: Optional[Pointer[Name, _]]`, and the call writes `Optional(lend(name))`. |
| read of one union as another | One function in a module for each source, each set of arms that are still possible and each target takes the view: `selection_read(apply.target.lent())`. The caller keeps no view and repeats no origin. In a shared definition and in device code the conversion stays in the expression, because a function at module scope has no variables of the class and no device variant. |


**A joined loan names only filled places.** `origin_of(first, second)` counts as a use of both. An owner that only one branch fills stands in a `Keep` that the surrounding block declares. After `var visit, path = project^.unpack()` the origin names `visit.id` and no longer `project.visit.id`.

**None has no type.** Mojo infers neither a type nor an origin from `None`. Write the type where a variable or an input starts without a value: `Optional[Facts[ImmStaticOrigin, MutUnsafeAnyOrigin]]()`.

**Structs that contain loans.** Parameterize a struct by the origins its stored fields need. Supply the proven read and change origins at construction, use and release. For example,

    struct Env[origin_r: ImmOrigin, count_origin: MutOrigin]:
        var view: View[Self.origin_r]
        var count: Pointer[Int32, Self.count_origin]

    def run[r: ImmOrigin, m: MutOrigin](mut env: Env[r, m]) -> …

Use a common parameter for read origins and another for mutable origins only where they cover the required interval with the supplied access. Follow Field.content and the actual loan representations. Count the real receiver and capture loans in `Layout.reads`. A scalar read represented by its value or a saved position requires no origin. A constant with stable storage uses the same loan forms as other places ([part 2 §11](02-values.md)).

**Releasing a field.** Carry the origins of the enclosing struct into the selected step. Use the actual payload type after a take. Never cast away a loan origin to enter a closed work list. The entry owns the value until the last continuation finishes. At enqueue, specialize the thin function with the actual payload origins. Recover that same type at the address inside the step. No loan of the place escapes the step.

**Interior origins.** In Mojo 1.3.0 changing a value ends its interior origin, including that of `Span(list)` or `Optional.value()`. In `s = "0" + s`, materialize the new text in `emit/expressions/places` before replacing s. Reborrow only from live backing.

## 3. Which form a loan gets

Use Binding.mode and storage, the native type, Use.access, activation and support. A lending use keeps the backing through its last dependent observation or end. A transferred owner changes hands at the given cut. Preserve the same convention across callees, dispatch, threading and closures.

| Type | Loan for reading | Loan for change |
| --- | --- | --- |
| number, `boolean`, a union of only these and `null` | value only for a stable read with no address, escape, identity or backing requirement, otherwise a constrained loan | pointer |
| other union | loan of a union ([section 4](#4-loans-that-can-be-missing)) | pointer to the whole union |
| `Slice<T>` | view | view |
| function, interface | the selected typed environment, receiver or span with its dispatch information ([part 4](04-functions.md#6-function-values)) | pointer to the variable holding the value |
| a loan, such as the content of a variable of the type `borrow<T>` or `mut<T>` | the same loan, for reading | pointer to the variable |
| everything else | pointer | pointer |

| Where the loan is | A pointer of this table is there |
| --- | --- |
| input | a reference: `x: T`, `mut x: T` |
| input for reading of a type that owns a Word or an UnsafeCell in place, including the cell itself | a typed read pointer to the actual place. Use the original storage at every call. |
| other input for reading of a type of a library or a type that owns a native class in place | a reference retaining the original address and read access |
| binding naming a stable place with permission to reborrow | use that place directly |
| local binding of a place | a native ref with its actual origin |
| other binding, result, field, capture or item | retain the appropriate typed storage or result convention |
| behind a function value or an interface value | the selected typed field or the live object it borrows |
| input of a library | what the library declares ([part 6](06-libraries.md#5-forms)) |

**Why a loan of a number is its value.** Nobody can change the place while the loan for reading lives, and a number has no address that a program can see. So the value says the same as the place. Mojo passes numbers and `Optional[Int32]` by value also if an input is declared `x: T`. A pointer to such an input leads into a frame that is gone, and the address checker did not notice it (P18). Here no such pointer is made.

**Cells and library types.** Keep one pointer convention for cell inputs at direct calls, through dispatch and on entry into frames. A loan stored in a field already has that form. A read pointer leaves ordinary fields read-only. Only the cell operations change state (G2). Check two read aliases of one word, also inside a struct, through a saved loan and an indirect call at both optimization levels. The second read must see the first store. Keep the address of register-sized native records when required (P26).

**An addressable place.** Keep a known reference as a reference, including a receiver. Project only from a retained backing with permission to reborrow. A saved selector remains the value from the earlier check, even after an intervening write to its source variable.

**Two readings of one owner in one call.** `f(a, a)` with two inputs that only read lends `a` twice. Shared says for each input whether its source stays as it is until the call. The writer does not compare the inputs of a call with each other.

**Reading inputs.** CopyValue makes the requested value at observe. MoveValue takes the selected occupant. Lend keeps the grant. SelectOnly preserves coordinates without a load. Bind the reference at activation and use the selected conversion.

**A local loan can have its own variable.** For example,

    export function go(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }

    def go(mut a: Int32):
        ref p = a
        p = 5

Bind a native reference after any preceding private check handler. Assign through it with the exact permitted right. Where the binding itself can be replaced, store the new loan without retaining the earlier reference.

**A loan of a loan.** A place that holds a pointer is read through it, so a loan of `p` for the place that it refers to is the same pointer. Only a loan for change of the variable itself, such as `mut<borrow<T>>` inside an environment, is a pointer to a pointer.

**Function and interface values.** Keep the exact environment or receiver type through the dispatch of [part 4](04-functions.md#6-function-values). The caller keeps each borrowed object and its loans alive. Use the prepared capture mode or the access of the selected method. A consuming case transfers the owner once. P27 checks two environment lifetimes.

### Local references

A loan used only as a place stays a place. For a stable local with an initialized declaration, bind `ref name = place` on its successful edge. The declaration of a loan of a local, of an input or of an element follows the same rule: `ref p = xs[i]`. This includes a text: `ref command = words[0]`. A `StringSpan` in a variable borrows the bytes inside the string, and Mojo 1.3.0 ends such a borrow at the next use of the list, also at `len(words)`. Only a value that is a span already stays one. A pointer in a variable is only for a loan that is replaced, lives over a wait or is an element or a field whose place needs a new evaluation. Mojo keeps a value alive as long as a named pointer to it can meet a loan without an origin, so a value with a planned release could not end behind such a pointer. A reference does not do this. Use Storage for mutability, sharing, holes, escape and suspension requirements. There is no scan of definitions. A read through a loan can copy a scalar only under the first row of the table above. Only two mutable elements of one list that are lent to one call need a pointer without a tracked origin, and the call makes it. For results use the given origins. For a projection crossing suspension follow [part 3A](03a-projections.md). A saved coordinate adds no origin parameter of its own.
## 4. Loans that can be missing

A loan for reading that can be missing is a loan of a union with `null`. Mojo needs a form for the loan of every union, so this section has them all.

**The loan for reading of a union is the union of the loans of its arms.** It has the tag and the loan of the arm that is there, and it does not refer to the stored union:

| Union | Loan for reading |
| --- | --- |
| `int32 \| null` | `Optional[Int32]`, the value |
| `V \| null` | `Optional[Pointer[V, origin]]`. A struct that stores one names the origin of its field |
| `Shape \| null` with an interface, or a function type | `Optional` of its loan |
| other host choices | retain the selected typed payload under [part 2A](02a-alternatives.md) with its actual origin, tag and access |

- **From a stored union**, read the tag and lend that arm in its own form. The tag cannot change while the read loan lives. A loan for change points at the whole union. Lending it for reading follows the same rule.
- **Origin of an optional loan.** A present arm keeps its proved origin. An absent arm carries no address. When None alone cannot determine a parameter, use the expected optional type with the origin of the enclosing binding. Lend the content of a present optional through the owner of the optional.
- **An optional loan that widens to a union with fields.** The loan of `V | null` has no tag. Build the tag of the wider union from the test for a value: the number of `V` where the optional is present, and the number of `null` otherwise. The optional itself becomes the item of the arm `V`, and every other item is absent. Name the loan first where it is not a place, because the test and the item both read it. A plain insertion of one arm would set the tag of a value that can be missing.
- Widen a loan by the checked arm correspondence. Keep the original storage alive and preserve identity of every addressable arm.
- **After a test for scalar arms**, the destination may store the number and tag by value even though the source is a loan. Read the selected typed payload with its original width and tag. For a scalar or function beside `null`, use the optional loan of the arm. Only an owned union or a loan already represented by its value has an `open` method.
- A test compares the discriminator before projecting a field.
- A field shared by several members belongs to the stored value in each member. The common compiler excludes fields that hold loans from shapes. The target selects the address by the tag and takes its access from the union.
- A record, an array or a slice with a union inside is lent as a whole and never widened. The loan of the union is made when the field or the element is lent.
- A read input of union type borrows the complete value when all suppliers permit it. Otherwise pass the [typed view](02a-alternatives.md#borrow-a-whole-union-or-pass-a-typed-view) by value. The payload still belongs to its original owner.

    function find(m: Map<string, Row>, k: string): borrow<Row | null, m> { return m.get(k); }

| Source of a `borrow<V \| null>` | Loan |
| --- | --- |
| a place of the type `V` | the pointer |
| a place of the type `V \| null` | the pointer to what is inside if there is something, else `None` |
| a written `null` | `None` |
| `m.get(k)` | take the optional loan returned by the selected method, preserving its supplied backing |

So `f(m.get("a"))` with an input `x: V | null` passes the loan on. After the test `=== null` it is a `borrow<V>`, which is the pointer itself.

**Arms with an origin of their own.** Preserve the origin carried by a callable or interface arm. An arm lent from the union derives its origin from the union. The read companion expresses both origins when the binding distinguishes them.

**Conversions to an optional loan.** A single lent arm becomes a present optional with the same origin. A choice, an argument, a field and a result use the same conversion. Read the pointer payload with `value()[]`. Copy only for an owned result.

`mut<V | null>` is something else: through it `null` can be stored. It is a pointer for change to the whole place, and cannot be widened. A loan for change that can be missing does not exist in the language.

## 5. Rules for loans

The shared compiler checks source loans. Mojo checks the represented origins and access. The target must preserve the supplied separation and ownership, including where a native form would lose a check (P18). Each rule below has one owner.

| | Rule | Owner | Shown by |
| --- | --- | --- | --- |
| G1 | A loan is made only by a selected Lend or a call that lends, with the access that it states. A fixed place or a local reference retains its origin. An input may lend its address only when passed by address. No lowering may erase the origin of a local alias. | `emit/frame/held` represents the access and origin. `emit/adapters/apply` checks the address argument. No name for a cast stands in `tree/intrinsic`. | structure |
| G2 | Pass on equal or weaker access. Interior change needs the corresponding carrier instruction and caller proof of exclusion. | [part 10](10-machine.md) | inspect twice with no writer |
| G3 | Respect the supplied observation and activation at each cut. Keep native claims on every intervening exit. | selected uses and cleanup actions | `a+b` before a later mutation |
| G4 | Keep each granted right through its required interval. Bind the actual projections at the call. Never form new pairs of potential sources. | Use.access, support and activation | a branch exchanging two writers keeps the selected order |
| G5 | Prepare receiver and actuals once before choosing direct, known, closure, interface or foreign syntax. Separate granted projections as in §2. | `emit/expressions/calls` for every path | `swap(row[i],row[j])` checks both before the exchange |
| G6 | Preserve each saved place, evaluated index and supporting right through its last dependent use. | selected binding supports and `emit/frame/bindings` | suspend a call between two arguments |
| G7 | Function and interface values retain the selected typed environment, object or span. Access follows the actual delivery. | `emit/types/dispatch` selects the matching entry of part 4. | structure and programs, `foreign` |

**A consuming round.** Bind the indicated item once on delivery. Retain the selected mutable references with their actual origins, including backing used by the round. Preserve the homes for any outer owners the round can empty. Keep the pending transfer, occupancy and exact departure through the consuming end. [Part 5 §7](05-tasks-and-threads.md#7-sequences) specifies when to deliver the result of close.

**What replaces each check that Mojo cannot make.** A source error stops verification. A contradiction in a checked program or in an address argument stops emission. Runtime primitives below are trusted implementations of the indicated operations. Their tests exercise the contract on Mojo. A test alone does not establish it.

Read Facts.loans for propagation, comparison, ownership and replacement. Use the supplied Support for each backing and part, including its last use and reborrow permission. A stopped edge creates no normal path.

The bounds of these guarantees matter. Mojo cannot validate an arbitrary unsafe implementation of a native declaration. Nor does the shared compiler prove the implementation of the runtime primitives. The declaration and the runtime must obey the contracts above. A failure of any row blocks a release.

**Order in G3.** The shared compiler proves that a live loan survives each access in core order. In `let p: mut<A> = a; p = new A(5); return p.n;`, replacement through the mutable loan is valid.

The shared applications `lent` and `holes` run with `-O0`, `-O3` and the [host memory check](08-tests.md#memory-checks). Each run must match its expected output.

## 6. Moves, stores and exchange

| Operation | Output |
| --- | --- |
| MoveValue of a whole owner | `x^` for a move, the native value for a trivial transfer |
| MoveValue of a part | consume a tracked field or take from the selected typed storage |
| Store to a vacancy | install the prepared value once |
| Store with a live old owner | preserve the incoming value, end the old occupant and install once on either outcome |
| Store.condition | decide on the old observation before computing a replacement. The skipped arm has no installation |
| Update | read old before right and compute at the specified width. Reuse the replacement and installation rules |
| `replace(place, value)` | take the old value as the result and install the evaluated new value with no intervening end, callback or failure |
| `exchange(i, j)` | [part 2](02-values.md#6-lists-and-slices) |

A place that was moved out and is filled again is followed by Mojo for variables and fields. For a place behind a pointer, `Program` proves that it is filled again before anybody reads it.

## 7. Releases

For fixed arrays release element count minus one minus j for j from zero up to but excluding count. Continue after a failing release and keep the last error.

**Storage and destruction.** Read Facts.contents, Facts.ends and the selected effects. Propagate only additional physical storage needs along owned edges.

| Case | Form | Example |
| --- | --- | --- |
| No disposal or support | ordinary value | `const n=1` becomes `var n=1` |
| Plain, fully tracked and with all dependent uses visible to Mojo | ordinary native destruction | `return s.byteCount` reads s before automatic disposal |
| Native cleanup or backing must last to an explicit point | actual consuming use at that point | `use(view)` precedes `endvalue(backing^)` |
| Observable strong end | consuming use at its action, even for a scalar payload | `w.upgrade()` before `endvalue(x^)` |
| Hook, fallible work, owned dispatch, task or sequence | explicit generated call at the checked action | `using g=m.lock()` ends with an unlock |
| Recursive native work | traversal in section 9 | `move(root)` transfers the entire obligation |

A hidden pointer can outlive Mojo’s last visible read. Keep stable backing and consume it at the projected action. Never infer weak observers or drop visibility locally.

**A type is planned as a whole.** Follow Cleanup for every owned function and interface, even for an empty environment. A known nonthrowing environment can end directly. Otherwise the number in the value selects the release ([part 4](04-functions.md#6-function-values)). An owned interface owns its object. A loan copies the dispatch fields and carries no obligation to release the object.

A type that copies implicitly has no planned end, and that holds for a union of such types too: `Allocation | null` stays an `Optional[Allocation]`, also where the address in it leads back to a type that owns the union. The shared compiler plans no end for it, so a home that must be emptied would stay full at the end of its scope.

Mojo checks consumption of `not Deinitable` structs on every path (P1). A diagnostic indicates a compiler defect. Dispatch descriptors copy their fields. Their ends and those of manual storage rely on the plan.

**Calls.** `save(load(),parse())` leaves the first owner with the caller until the invocation cut. A failed parse takes its cleanup edge. Once save takes it, even a failed save has no caller end for this owner. Retain any borrowed carrier until after the call and through its error cleanup.

### Answers before an end

An end can take away what a condition or a result reads. Read the answer first and give it a name, then run the ends: `var t_1 = weak.upgrade() is not None`, the end, `if t_1:`. This holds for a comparison with `null`, `is<T>`, `??`, `&&`, `||`, a label test and a loop condition. A literal needs no name.

### Private handlers

Decide the two parts of a local binding when writing it. A private handler protects an operation or translates a native failure. Its top-level typed locals belong to the surrounding block. Start a declaration list before writing the operation. Send the typed declaration there and only the initializer assignment to the protected body at its evaluation point. An uninitialized binding contributes no statement to the body. Do not inspect a completed body to turn declarations into assignments.

Nested handlers at the same block depth share the outer declaration list. A branch, loop body or other lexical child keeps its own locals. A private handler there uses that child's scope. The extent of a handler does not change the stack of pending expressions. Complete expressions at the existing failure boundary. The handler and success route see the same bindings. Never evaluate an initializer on both paths. Check the value after a successful call, the order of ends when it fails and a native error translated inside a cleanup handler.

Use `Optional[T]` for a whole saved position that can be vacant. Initialize once, project only while present and take or clear at the checked end. Keep native field moves for a complete decomposition with ordinary destruction. A partially moved aggregate is not a full optional. Its remaining fields still follow the checked plan.

**Writing work.** Choose the retained physical homes from the ordered binding list. Project body.cleanup(retained, needsPlan) once before visiting statements. The [native exit rules](writer.md#choosing-the-native-exit) cover every scope, handler, local replacement and finalizer. The [file example](body-readings.md#3-three-uses-of-a-file) shares one fallible release.

- Enter at the projected key with the actual waiting and closing context. Distinguish a null region from a local entry and NoWork from an absent or impossible event outcome.
- At OrderedStart enter the specified suffix. Test each enabled end against the entry snapshot, consume its duty first and preserve the last failure through all later ends.
- At StepRef use the named Guarded or Action step. Follow the supplied successor. A failing action uses its own residual departure. Never repeat the consumed prefix.
- EndValue consumes the indicated whole or parts. EndRange consumes the removed interval in descending order after shortening. EndOffer consumes an unaccepted offer. ReleaseStorage is the native storage obligation.
- In `try { x=f() } catch { read(x) }`, leave x intact if f fails. If ending the previous occupant fails after successful evaluation, complete the selected installation before entering the handler. A later arrival cannot install again.

**Kept storage.** An owned variable or input whose type Mojo ends by itself is an ordinary `var`. This also holds when a branch, a loop or a `try` takes it or one of its fields and fills it again. Mojo follows the variable and each field of it on every way, and the checked program always fills a missing field before the variable is used or ends.

The support selected by shared determines which owners need declarations before a choice. For a direct loan of an ordinary synchronous owner, initialize the local on the supplying path. Its own origin reaches the join. An interface view into a conditionally filled optional would instead refer to an interior origin invalidated at the join.

A borrowed union can instead store pointers to its alternatives. When a pointer can outlive the supplying arm, initialize the enclosing home before the choice and fill it only on the supplying path. A bare local initialized in just one arm does not keep the pointee live through the joined read. In `read(first(false) ?? new B(8))` this produced 0 instead of 80 under optimization. Keep the original support, loan rights and end point.

```mojo
var right = Keep[B]()
if missing:
    right.fill(B(8))
    chosen = lend(right.at())
```

`Keep[T]` holds an owned variable for one of five reasons only:

- A borrowed union carries a pointer into the selected conditional owner beyond its initializing arm. The empty home exists on both paths.

- The storage lives over a wait. Mojo does not follow a field of a frame.
- The type has a planned release and the end depends on the way. Shared supplies the flags of that end. This includes an operand of a loop test whose two exits both leave its scope.
- Another local holds a loan of it or is a reference into it, it moves later, and the body has an erased origin (section 3). A local that only holds its own value is no reason.
- It is an owned capture of an arrow whose body takes it out of the environment, or of a function that is called once. A call takes the capture, and the function value can still end without a call.

When a guarded local carries mutable origins, initialize its storage from the value if the value exists at the declaration and nothing fills the place again. An ordinary, non-suspending body with no enclosing handler can use `Keep(item^)` at that declaration if the selected local has no prior reservation or later store. Mojo then infers each origin from the initial value. A frame, a catching scope, an earlier reservation or a later store needs the separately declared home. Both forms follow the same selected take and release plan.

`there` asks for its content. Take the value whole with `home.take()`. Never take it out of the place that `at()` shows, because the home would still count it as there.

| Content | Storage | What is left at its end |
| --- | --- | --- |
| a type that Mojo ends by itself | `Keep[T]` | `empty` ends it |
| `T \| null` with a planned release | `KeepMaybe[T]`, whose absence is the `null` itself | `empty` asserts that nothing is there |
| another union with a planned release | `Keep[U]`, and `U` has the trait `Leaving` | `leave` ends a native arm and asserts that no planned arm is there |
| any other type with a planned release | `Keep[T]` | `empty` asserts that nothing is there |

**A field out of kept storage.** A field cannot leave a value that lives over a wait, because `Keep` counts only the whole value. The writer keeps the first such place of a module in its `Link`, and `emitModule` answers with the refusal `MOJO_MOVE` instead of a tree, until shared gives the state of the field. Example: `const a = await load(); if (when) { use(move(a.rows)); } a.rows = [];`.

A planned value that is still there is a defect of the compiler and stops the program. No storage forgets it. The absent arm of a union needs a flag only for a binding with a name in the source. A generated name is taken whole on each way.

**Shared variables.** A variable that closures change is an ordinary variable of the body, or a field of its frame. Each environment holds a pointer to it. It needs no box, because the checked program proves that the owner outlives each environment that lends it. A box remains only for the arm of a recursive type.

**A write into a mutable input or an owner behind a pointer.** Assignment in Mojo ends the old value. When the plan has ended it already, write with `fillplace`. This also holds for a field whose type has a planned release in a method that changes its object. Only the receiver of a constructor starts without old values.

**Heads of errors.** A handler that waits needs its error after the wait. Give the native exception its own name, fill the kept variable of the program from it, and take it at the start of the handler.

**Flags and storage.** Initialize Region.initial in order on every scope activation. Snapshot Entry.sample before departure and entry changes. Apply each enabled write once with the indicated unless guard. Skip the before list of an inactive end. Save live flags across a pause.

A native catch can see both a failure before a transfer and a bypass after it. When Mojo cannot prove which occupants remain, reserve manual storage for those consumed by the bypass, including any displaced result. This applies to close as well as return, including an end resumed after a finalizer in a consuming entry. Only the checked guards authorize an end.

A native `finally` stands once for all ways that enter it. When some of these ways end an owner behind the finalizer and others leave it to the code after it, the end stands under a test of the way, and Mojo does not follow such a test. The owner is a `Keep`. An owner that every way ends, or that no way ends there, stays an ordinary variable.

Use a variable when Mojo tracks initialization and consumption on every path. Use `Keep` only for one of the five reasons above. For explicit destruction or a join that needs separate parts of a planned owner, `Space` denotes the typed storage plan in §12. Move it only empty. Its destructor cannot discharge a claim. Install only in empty positions and take only present parts. Finish or transfer each before retiring storage. A plain Release is exactly Storage. Preserve its native work. A NoEnd value such as text or an implicit copy of a nullable native handle uses a self-releasing local or Keep. A tag test never creates an end. Replace occupied, automatically destructible storage by assignment only if no projected end took its contents. Install directly on an empty path. Never invent an end for an implicit copy or infer occupancy separately.

**Construction.** Use ConstructorBody.receiver and the supplied FieldGroup or individual initializers. Group only those fields named together. Otherwise write the individual fields on `out self` or use separate typed homes until completion.

For `if(c){this.a=f(); this.b=g()}else{this.b=g(); this.a=f()}` let a subsequent check fail before the required d arrives. Both a and b are present. Execute the projected Guarded step for acquisition order, for example `if b_newer: ...`. The true arm ends b then a. The other ends a then b. No hook runs here. If b fails first, its failure departure selects the remaining a. If a also fails, report a. Never append the success suffix a second time. After the last required field arrives, a later failure follows the whole-object route instead.

Failure of `third()` before Replace leaves `this.a` intact. Use the supplied Install changes and Select tails.

In `if(test) this.a=first(); this.b=second(); this.a=third()`, with d still absent, the conditional Replace distinguishes the two arrivals. Occupied replacement preserves the old position through detachment. The failed old end still leads through Install with this position. FirstStore gives a new position, as does a permitted refill after an actual take. For a failing check emit the supplied comparison, `if b_newer: ...`. If test was true, end b then new a. Otherwise end new a then b. Never use the empty instant before Install to choose the rank.

**A part that is moved out.** Mojo requires a field moved from a variable to be restored before the variable ends. The checked program does so. If a part of a planned owner can remain absent, store that part separately under §12. Consume it once. The plan names the remaining parts, including those without a hook. Moving out a union arm empties the whole union.

**A permanent field move.** Mojo refuses to destroy a record after one of its fields has left for good. A checked move out of such an owner uses the consuming unpack from part 4. A record with its own end hook must remain whole. Shared rejects a move that would leave this hook without its receiver. If all fields stay or return to their original places, keep the ordinary record.

After the last whole use, unpack once into the fields' own homes. For example, write `var kind, code, message = report^.unpack()`. Unpack a saved result of a call after evaluating the call and before transferring its field. For a nested move unpack the enclosing records from the outside in, only along the selected path. Keep the other fields where the unpack put them. A later refill of a sibling writes that sibling's local. It does not restore the permanently absent field. A store of the whole record in a loop still assigns its original variable for the next iteration.

Use individual destinations when at least two fields carry a mutable loan or need a planned end. All destinations are taken before a checked operation can fail. A field with a planned end keeps its source position in the cleanup, including on a failure between two transfers. A field that nobody reads and that has no planned end can end at once under `_`. Never infer a move from a last read. A loan of a field cannot outlive the native record that supplies it. Use the selected owned value when the loan would cross an unpack.

The split stands before the outermost statement containing the move that no use of the whole record can follow. A use in the same loop counts as a use that follows unless a whole replacement supplies the next iteration. If there is no such enclosing statement, split before the statement that moves the field out. `selection/flow/splits` chooses these sites from `selection/flow/order`. `emit/slots/split` writes them. Each projection of a split record starts at the home of the corresponding field.

A whole replacement of a split variable first assigns the original owner. Unpack its new fields into the same live homes before the next use. Within a branch, a reference to a whole record in the other arm does not prevent unpacking here. Keep a nested field home outside the choice if separate branches can each take one of its fields.

An optional field can leave permanently along one path while another refills it and uses the owner as a whole. Only when that later whole use prevents unpacking, and only for a record with no end hook of its own, move the payload out while leaving the optional empty. For a known present payload use `take()`. For an optional that might be empty, exchange it with an empty optional by `swap`. No payload is constructed. Keep the source refill in its original position.

For example, after the last use of a cursor as a whole, transferring
its position and reading its number takes this form.

```mojo
var at, id = child^.unpack()
p.at = at^
p.id = id
```

A returning branch may consume the current record even if a different
branch replaces it and goes round the loop. A write to a field can
restore that field. A write of the whole record starts a new value.
For nested moves, take apart the containing record before the child.
Apply the same rule to a saved result that has no source name.

A field that is there on some ways only has a flag in the cleanup, and Mojo follows no such field. Each of these fields is a `Keep` with the name of the field. A record is taken apart as above, and the field goes into its `Keep`: `value.fill(self^.unpack())`, later `value.take()`. That holds for `self` of a consuming method too. A constructor that can fail in this state writes all its fields into such variables from its start: `var left = Keep[Int32]()`, `left.fill(Int32(2))`. Where the flags say that the object is whole, its end is `Item(Which[1](), left.take(), right.take()).release()`. Where the constructor ends normally, `self.left = left.take()` fills the object. A use of the whole object, such as `this.tell()`, needs it earlier: then these lines stand before the outermost statement with the first such use, and `self` holds the fields from there on. That needs no store into a field from this statement on. Otherwise the constructor keeps writing into `self`. A constructor whose fields are there on every way writes into `self` directly.

A method that gives up one arm of a union consumes the union. It moves the arm out of the payload with `self.payload^.unwrap[T]()` and copies nothing.

**Jumps across loops.** For a break or continue to an outer loop Mojo
tests a flag after each intervening loop. Mojo cannot correlate that
flag with the state of an owner on the ordinary path behind the loop.
For scopes left by the selected jump use `Space` for owners consumed
there or moved or written in the intervening loop, including a field
move followed by a refill. A direct exit alone needs no such storage.
`selection/flow/order` finds them once for each routine: a jump with loops
between its statement and its target, and the owners of the scopes that
it crosses which stand outside of the outermost of these loops. An owner
with a planned release always counts. Another one counts when these
loops move it or write into it. The home of such an owner is a `Keep`.

**A failing release on a jump.** Follow the failed departure to its handler or finalizer with the remaining owners. End a displaced result only at its supplied end. A finalizer cannot return, break or continue out of it. Its error can replace a pending jump. An await suspends in the finalizer under CLOSE01 and later resumes the saved transfer. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function, even in unreachable code and in an async sequence. A yield in a protected body or handler remains supported.

**Inputs in a `Space`.** The routine prologue places each parameter in its selected native home.

**A call with no normal return.** Keep any owner still present on a possible failure. Use manual storage only when native checking requires a consume on an impossible continuation. Never insert an end before the call to silence that check.

**The store after a release.** Execute the required installation at the given point. A native finally around just the old end is sufficient when the installation is the same unconditional work on both outcomes.

**Type ends.** Use the selected ends and signature. A hook gets its mutable receiver once. Consume the required fields in their specified order, including after a failure. Follow the actual callable or producer alternative for environment cleanup and close. Releasing storage alone never invokes a second hook.

A type used only for layout does not acquire a release routine. Require a consuming demand before emitting one. Consume the whole at its checked point only when its native destructor preserves all observable ends. The published ClassForm.category of Owner identifies a platform owner. It can read its loans and perform observable work. Its own end cannot fail under the external contract. A violating provider has broken its contract. For a fallible sibling continue the ordered run and propagate the last failure under §8. Its native destructor ends that one opaque value. The checked program forbids hooks on external classes. For a program class HeldTicket wrapping native Ticket, run the hook on HeldTicket, then end the field once even if the hook failed. In a Tsonic aggregate, propagate the need for ordered destruction through owned edges of TypeContents. A value or handle needing only automatic storage does not impose this order. Read visibility of the last strong owner from shared. Do not search the type table for weak handles. When taking a record apart, passing a register-sized member by value does not consume its container. Discharge the remaining shell once without ending a transferred part.

**The loan of a union with several origins.** Names of origins in the read companion follow the selected loan bindings. Project a stored arm from its live owner. Preserve the originating parameter for a callable or interface. Derive the selected view and its arm tests from those same origins.

## 8. Releases that fail

**A result with a finalizer.** Preserve the value across the finalizer. An owned result saved before the try returns after the finally. A borrowed result keeps the origin of the actual owner through that transfer.

**A departure through a handler.** A `return`, `break` or `continue` out of a native `try` with a handler can cross scopes outside of the `try` whose releases can fail. Their failure must not reach that handler. Leave the `try` first by `break` out of a loop around it with the number of the departure, and run the releases of the outer scopes after it.

**A finalizer that always raises.** Nothing follows such a finalizer. A failure of the body ends in an empty handler before the `finally`. A value that the body returns is evaluated and discarded, and the body then leaves the `try` by `break`. A returned owner with a release of its own is no such value: it waits in its home, the finalizer runs after the loop, and each error path of the finalizer releases the owner that waits on it. A return, break or continue cannot leave the finalizer.

**One run.** Generate each action once per execution. A fallible action whose continuation still has work needs a narrow native handler. Its failure successor may differ from its success suffix. Share code only where the checked continuations agree. A direct raise is valid only for an immediate escape with nothing left to do. For `throw e` followed by a fallible b and an infallible a on both routes, write

    except failure:
        var pending: Failure = failure^
        try:
            b^.release()
        except next:
            pending = next^
        a^.release()                   # cannot fail
        raise pending^

**Sharing a suffix.** OrderedStart.index identifies the common tail. Use the supplied success and onFailure. General steps retain distinct failure successors even when two actions have the same spelling. No native comparison of paths or inferred release order is needed.

Mojo generates the body of a native `finally` for both outcomes. No planned run nests its tail there. A single fixed action such as filling a place or freeing a block can still use `finally`. A source finalizer is emitted once with the waiting exits of [part 4](04-functions.md). Frame dispatch selects a single close function. The loop over release steps and the runtime loops over elements keep the last failure in the same way.

## 9. Deep structures

Use the typed indirection of [part 2A](02a-alternatives.md) to break an inline cycle. A box stores one known type with the actual origins of its fields.

Release through fields, lists, unions, interface values and captures uses typed continuations at any depth within available memory. A release started inside a user or library hook is a nested call, limited by the native stack. This includes `Rc`, `Arc` and `Map`. Both paths preserve order, exactly-once release and failure precedence.

**Which types.** Take recursive groups from shared TypeContents, including plain ends. Use iterative steps for cyclic groups with retained work.

**One answer for call and definition.** A numbered release function is written if the program ends an owner of the type, or if an owned function value of the type goes to a selected native function. In the second case the adapter around the native function ends the value and the program itself names no end. The layout collects these function types from the signatures of the selected native functions.

**Traversal.** `layout/step` assigns a stable identity to each concrete step for the writer. The identity is used only to name generated routines. One stack stores the pending continuations. Each entry has the stable address, a thin function and a UInt32 part cursor. This is 24 bytes on Linux x64 including alignment, measured with Mojo 1.3.0. Only the list grows. Start by appending the first entry. Keep the active callback on the list and copy the address and part for the invocation. Before descending, retain the slot with the next part when the parent has more work. Otherwise the first child reuses that slot. Append subsequent children. Pop the slot after an action that schedules no work, including on failure.

**Cost on Mojo 1.3.0.** Even a recursive root with no children allocates the list buffer. Storing the callback of Releases[E] directly in the same struct, in an inline entry or in an Optional makes the compiler exit 139. Recheck at every Mojo upgrade with the Int case in `.temp/juno/mojo-1.3-callback-field/start.mojo` and its adjacent runtime. The release entry takes the actual field directly and infers the origins from it.

Before invoking an author’s hook, queue the continuation for every remaining part. A hook cannot add work to the list after it raises.

**A hook that writes through the receiver.** Mojo 1.3 checks a generic body before it knows the actual origin. Only when the selected hook writes through its receiver does its step require mutable change positions. Keep the binder general. Name a zero-size `HookOrigin[o]()` witness for each such position and specialize the step with the witness's `value`. The constructor requires `o.mut` at compile time. The native spelling then preserves the same origin and mutability. A type-only use can skip this check. Mojo 1.3 rejects a static function returning an origin for the alias because MutOrigin is not a concrete result type. Compile an immutable substitution and require the receiver diagnostic. Check again at every Mojo upgrade.

- Requiring a mutable argument on the binder fails in the open entry.
- Requiring it on the entry fails in the enclosing record's ordinary release.
- Requiring it on the record header excludes its shared views.

Take each parent once. Save the next part before a hook or a descent, and keep the parent in stable storage while a child borrows it. The continuation runs with the enclosing executor, or with `NoneType` if no executor is needed. The runner keeps the last failure and continues after any failed hook until the stack is empty. Values that end directly keep their direct release paths.

For a Node, push its remaining fields before its hook. Take each child from its typed optional, queue the box release before the child and visit the child first. Empty optionals enqueue nothing. A nested traversal entered by a hook owns a separate work list. Test both a deep chain and a mixed recursive group with failures in the parent and the last child.

- **Order.** The entry for the rest of a value is under the entries of the active part. So a part is complete before the next one begins, and a block is freed after what is in it. That is the order of nested calls.
- **The value in an adapter.** A struct that holds a function for a job or entry names the origins of the field as parameters. The release function accepts those same origins at a refusal, after the call and in the destructor.
- For a list use a UInt32 cursor with zero for entry and the one-based saved index for the next step. Detach before ending and keep capacity. For a complete transfer the step must accept the exact field origins. Never replace one by a guessed wildcard.
- **A part with no step number** ends by a call, as everywhere else. A release that a hook starts comes from outside of the group and has a list of its own.
- **A container in a container**, such as a list of lists of values with a hook, has numbers and steps too, also outside of a group. A container whose element can end by a direct call to `release` uses the runtime helper unless it needs steps.
- End a list of observable owners from the last to the first. Use the selected executor release answer both at direct calls and on the stack, including a task or sequence. Native list destruction alone cannot establish that order.
- **An environment** ends captures in reverse build order. If any sibling needs traversal, schedule every sibling that does work in that traversal. Push in reverse execution order. If all are direct, run them in execution order with the same failure handling. For `move(()=>f(a,b))` captured in that order, `b^.release()` precedes `a^.release()` even if b fails. End storage last. Free only a separate block.
- **One generic class or record has one release contract.** Derive the contract from its declared range. Each closed application supplies its actual operations. A class uses its nominal declaration. A record uses the open pattern from shared `Definitions.record`. Build the shared definitions once at layout and use them for both release selection and grouping. A field represented by an additional storage parameter uses that parameter for its end. If a release needs the executor or traversal, or a field whose type depends on a parameter needs a step, use typed steps for every application with a planned end. The struct then has no `Planned` conformance or consuming method. A surrounding container uses its element's step. Otherwise a struct that promises `Planned` writes the matching generic error parameter on `release`, even if no direct call occurs. Applications with native ends keep them. Apply [rule 62](../../../shared/design/hld/definitions.md) to each independent end. Where a supplied step is approved, carry the operation and its error type through just the calls that need them, as in `def last[E: Raised, step: def(var Self.T) raises E thin -> None](deinit self) raises E` with `last[Never, string_step]` and `last[Failure, job_step]`.
- **A type with a number gives one to every container of it**, because the functions of the runtime call `release`, which it does not have. This rule and the one for environments can each lead to the other, so `layout/step` repeats both until nothing changes.
- EndRange consumes exactly the selected interval at its checked end. Never end the removed elements a second time.
- **Typed continuation.** Specialize a thin function when enqueuing a place and pass it as a value. This avoids requiring the function itself during evaluation of a compile-time parameter. The origin parameters come from the exact stored type. For a container an empty type witness describes its element without evaluating an index or opening an absent arm. No witness is stored. A pending block free is a continuation under the payload.
- **Closing a chain of tasks** follows the frame links of [part 5](05-tasks-and-threads.md#6-closing). Call each active body at its own close point. The data traversal does not run a second request scheduler.

## 10. What the platform releases by itself

- Automatic destruction is sufficient only in the first two cases of section 7. A descriptor's native destructor can also run at an explicit consuming use. Distinguish this from trusting its implicit timing.
- Structs of the automatic group: by the destructor that Mojo makes for their fields.
- The plan ends everything else. Mojo has no collector.

## 11. Tests

| Proof | Group |
| --- | --- |
| Only the G1 paths may produce loans. Only the two files in G1 may refer to `runtimeLend`, `runtimeLendmut` or `runtimeLendstate`. Verify the actual origin and access on each ordinary projection. Reject a cast or untracked origin used as a loan, including through a renamed intrinsic. | structure |
| called cases for loans in locals, results, fields and unions (sections 2 to 6), closures made in a round of a loop, the order of releases on every way out, errors of releases. Apply the [host memory check](08-tests.md#memory-checks) and require zero live blocks | cases: `loans`, `closures`, `failure`, `unions` |
| a loan of a temporary that leaves its block, and a field that gets a value after its value was moved out | programs: `lent`, `holes` |
| owners of a library in a local, a list and a class, whose last use is before the end of their scope | command |
| a weak owner that sees the end of the last owner, while loans of other values are in use | programs: `weak` |
| 300,000 values inside each other: through the last part and the first, a list, a map, a union, an interface value, an environment and a `Shared` | programs: `deep` |
| `if(c) take(move(x))`, two guards where the first writes the second's input, empty finalizer, and replacement with a failing hook | inspect state and action trace on success, failure and close |
| `const w=x.weak()` then upgrade, a backing with only indirect users and mixed captures under dynamic dispatch | compare order and last failure at both optimization levels |

For suspension, return and forwarding see [saved projections](03a-projections.md).

## 12. Typed homes and remaining operations

The reference revision is `14536d8dce`. Across `runtime/**/*.mojo`,
143 lines contain 182 names beginning with `unsafe_`. Count each line
once, including eight imports. This section accounts for 73 lines and
[part 5 §15](05-tasks-and-threads.md#15-typed-frames-and-workers) for
70. Line numbers below identify the original sites. They confer no
permission. [Part 8A](08a-dependencies.md#safety-inventory) governs
each occurrence, including code reached only by libraries.

### Storage selection

Choose the home in the ordered binding list. Give an unconditional owner
its native variable. For `if (c) take(move(x))` with a planned release of x keep it in one
typed optional across the join. On the taken edge empty it before the
call. Only the other edge owes the old end. An x that Mojo ends by itself
stays a variable.
Mojo follows each variable and asks for its end on every path. It has no
drop flag. So an owner whose end depends on a flag, and an owner of a
nullable or tagged type with a planned release, has a `Keep`: an absent
arm has nothing to end there. A field that holds an absent arm gets its
next value with `fillplace`.
Keep the supplied flags for logical obligations that differ from
occupancy. Do not use the optional to select a different action.

When a record can be incomplete, keep the live fields in typed variables
or individually optional fields in the containing scope. Construct the
record once at the proved completion point. Break a recursive cycle with
the typed owner of [part 2A](02a-alternatives.md#recursive-owners-with-inline-fields).
Use the same representation in a frame. `Space` names this need in the
plan. It grants no access to uninitialized bytes. Do not split or move
an already borrowed object, change an observable layout, or convert an
explicit end into native destruction. If a field must stay at its exact
address while absent, show core the failing program and the attempted
typed representation. Do not exclude the source case.

| Runtime module and lines | Lines | Owner and required form |
| --- | ---: | --- |
| `storage/place` 25, 143 | 2 | For both read helpers a selected constant with proven static storage may shorten its lifetime to the result owner (§2). Only a routine return for the exact owner in the shared result binding and the present arm of `lendmaybe` may use `within`. Check the projection path against this owner, including a loan returned through the projection. Reject a mismatch before output. Keep the address stable for the entire origin, with no move, replacement or incompatible change through any enclosing object and no place behind a growable list across a change. Only the read origin changes. |
| `storage/place` 31 | 1 | Only the return writer may use `withinmut`, for a stable projection with both a mutable result and mutable access in the shared binding. Both origins require change access. Derive the origin argument from the same root of the path, never from a name. Enforce the stability conditions of `within` for the whole loan. |
| `storage/place` 37 | 2 | Only the return writer, including each arm of a returned choice, may call `withintext`. Require a stable projection from the exact owner as for `within`. A String lends its bytes as an interior projection. A text with an erased origin may not be its input. Reuse the identical read span without moving or changing its valid UTF-8 bytes. The owner remains live through all uses. |
| `storage/place` 42, 53, 55 | 5 | Only `_makeconstant` may transfer and retain its allocation for process lifetime. `constantplace` publishes one allocation of the static type under its unique key. `_keepconstant` never releases it. Only a read pointer with the static origin leaves the accessor. |
| `storage/place` 18, 34, 40 | 3 | Apply G1 and G2. Use a read or mutable reference with its actual origin. A shared Word or cell retains its identity. Only its specified machine operation can change it. No conversion from read to change. |
| `storage/place` 116, 123, 130, 159, 166 | 5 | Move the actual selected type, take and replenish its typed occupant, consume every field. Do not reinterpret a different type, forget a live owner or use a cast to implement replacement. |
| `storage/place` 193, 198, 203, 208, 213 | 5 | Apply the storage plan above at creation, entry, projection, installation, take and retirement. An empty home has no T to end. |
| `storage/arm` 3, 98, 99, 102, 110, 113, 121, 130, 131 | 9 | Use the scalar Variant or typed optionals of part 2A. Preserve distinct arm identities even at equal width, the exact tag and any required indirection. Move only the selected field. |
| `storage/arm` 180, 190, 232, 241 | 4 | Carry the selected typed loan in the read view. Transfer the view by value, with the original owner and element origin. Mutable access retains the whole union. |
| `storage/object` 12, 19, 25, 32, 39, 46, 52, 53 | 8 | Apply G7 to creation, selection, access and last end. Direct entries need no empty environment. Use a typed choice for multiple deliveries, a span for a slice and the actual provider contract for incoming cases. No dangling sentinel or address of a temporary. |
| `sharing/block` 27–29, 35, 46–48, 57–59, 73, 78 | 12 | On a fully owned typed pending list use `OwnedPointer` and take with `into_inner` once. On the mixed stack preserve the typed box of part 2A and its delayed release under §9, with the child before storage. Neither case permits unchecked allocation. For genuine shared ownership use the native shared owner subject to the last-owner rule below. |
| `sharing/block` 3, 15, 22, 157, 164 | 5 | Keep the parent and child types in the §9 traversal. A continuation names its next step and the typed stack supplying it. No erased address or second allocator. |
| `storage/slots` 2, 22, 28, 42, 61, 74, 84, 92, 102, 118, 140 | 11 | One import and the ten sites of [part 10 §6](10-machine.md). Preserve all zero-size, occupancy, overlap, alignment and loan proofs. Each unchecked operation still needs its own decision. Rust permission does not transfer. |
| `collections/list` 3, 121, 122 | 3 | Check growth and reserve before transfer. Consume the source in order with native extension or typed moves and append. Expose exactly the committed prefix. Do not grow over uninitialized bytes or take elements through an erased span. |
| `collections/slice` 42 | 1 | Row 22 alone admits the exact explicitly acknowledged subscript in an ordinary build. Retain the same span and rights. Use checked access in tests and everywhere else. |
| `text/text` 3, 34, 65, 99, 100, 103 | 6 | Evaluate and convert each part once in order, retaining all borrowed spans. Build a native String from those parts. No raw byte cursor or uninitialized text. |
| `numbers/number_text` 22 | 1 | Convert the initialized ASCII prefix with checked UTF-8 construction. Preserve the existing digit sequence, rounding and sign. No read of unused capacity. |

For automatic shared destruction use `ArcPointer` where its claim
semantics fit. When the last end can fail, keep the payload and its
atomic strong count in one owned cell. Only the transition from one to
zero takes and ends the payload. An upgrade compares and increments
only a positive count, checking overflow. Weak claims retain just the
cell after that transition. A reference count does not grant mutation
of the payload. The library owns synchronization and the failure route.
No cast may manufacture the change grant.

### Additional checks

Check the entire output, including imports, aliases, signatures and
generated uses. The 143-line count misses the unrestricted origins in
`storage/place` 8, 9, 11, `text/text` 7, 92 and `async/frame` 13, 154,
161, 190. Also check the 15 separate lines naming untracked origins in the runtime, including their aliases and users.
Cover their producers in `tree/intrinsic`, `printer/types`,
`selection/native` and `emit/types`. Distinguish a carrier name or
an example in a comment from an emitted type.

The seven writer lines in `emit/adapters` are separate. For
`checks.ts` 101 use an initialized plain device value on the actual
failure path. Any stronger device requirement needs the exact device
proof. For `local.ts` 66 and `runtime.ts` 49, 54, 60, 102, 123 apply
[part 6A](06a-boundaries.md#raw-addresses) only to the declared raw
operation. Preserve extent, provenance and access. Never extend that
permission to a common loan, text, list or union. The equal-width
scalar conversion in part 6A §19 does not permit pointer conversion.

Check both argument orders, failure between arguments, a conditional
take followed by replacement, a missing arm, a recursive arm and a
failed last end with a surviving weak claim. Include partial growth,
empty and non-ASCII text, the decimal exponent limits and both builds
of the acknowledged index. Compare output, error site, release order
and live owners under §11. A removed spelling with the same unchecked
operation behind another name still fails the inventory.

### Separated fields

Event.separations names fields that a Rust writer takes out of a holder before a conflicting access. On Mojo the loan in a field carries no origin that excludes the other fields, so the fields stay where they are and are read there. The event writes nothing.

### The receiver of a changing call

A saved changing loan of a local whose place needs no evaluation is a reference: `ref t = batch`. A named pointer keeps the owner alive up to its last possible use, and the planned release of the owner then has no value to consume.

Mojo moves nothing out of a place behind such a reference, not even a field: `t.value^` designates no origin. When the plan ends the old value of the place, `takefrom(t.value)` takes it out, its release runs, and the new value fills the place, which Mojo still counts as occupied. When the release fails, the new value fills the place first and the failure goes on. A name of a reference is read like any other name.

### A call that never returns

A native call with the result type never gives Mojo no end of the way. When something has been moved out before it, Mojo would ask for the missing value at the end of the function. A statement whose expression has the type never is followed by `unreached()`.

### Calls and ends that are proved not to fail

A function type and a type with a planned release can have `raises` in Mojo although the plan has proved that this call or this end does not fail. In a function without `raises` it stands in `try: … except: unreached()`. This holds for a direct call, for an end in a fixed order and for an end behind a test.

A native function without `raises` gives Mojo nothing to catch. Its call gets no `try` of its own.

### The parts of a construction that can still fail

A part of an object is ended when a later part fails. Such a part gets its name when it is evaluated, and the object takes it from that name. The end of the unfinished object uses the same name. A part that no end can reach stays inside of the constructor call.

### The first value of a place in a frame

Whether a field of a frame is occupied comes from Event.frameOccupancy and InstallValue.frameOccupancy of selectWithFrameStorage. An occupied field is replaced, a vacant field is filled, and a guard decides at run time. The writer does not conclude the answer from the mode of a binding.

### The last use of a value and its replacement

A distinct owned home initialized from a borrowed input stores a copy of the value. For a union, copy the selected payload from its read representation, including an optional payload. Apply this rule in the entry routine and when filling a suspended frame.

A read whose access moves takes the whole value from its home, also where the home has a wider type: `Keep.take`, `takeoption` and `^` give the value of the home, and the arm is taken from it afterwards. A local that a `Read` names without a place follows the same rule. It never becomes `var t = left`.

An input of a call whose use says `sourceUnchanged` reads the original place, also when the place has a wider type than the value: the loan is then made from the place in the type of the input. A call with a result reads such a place before every later statement, so its result gets a name at once. A call that already writes its successful result into a temporary uses that name. Naming the value again would copy it.

An origin-bearing record supplied to a direct `ReadOf[T, o]` input names `T` by `type_of` of the saved place before lending. Mojo cannot infer the record type backwards through the conditional alias. A saved record that seeds a list supplies its actual type in the same way.

The leading individual elements of a list belong to one ArrayBuild. Evaluate them in order, leaving saved owners in their selected homes until all succeed. A failure releases the saved owners and a suspension resumes with them. Create the list at that shared installation point and transfer the elements in order. Each subsequent spread or append keeps its own installation point.

An optional with a planned release must be consumed on every way, also when it is empty. The way on which it is empty ends it with `x^.deinit_assert_empty()`. This holds for the other way of a choice that moves the value out, and for the end of a traversal.

For an ordinary replacement, use the occupancy supplied on the installation. A live empty optional still needs its native end if the selected cleanup path has not consumed it. Evaluate the incoming value first. Where installation consumes the same saved owner, keep that owner in its selected home through the previous end. Take it exactly once at installation, including when it lives in a Keep. A computed value or a change of representation still needs its completed evaluation before the end. On a mixed start, use the guard sampled before changes. A previous end on this path discharges that obligation even when the end failed. A vacant place needs no second move.

A value that a comparison, a test or a call only reads gets no name, no copy and no `^` of its own. A constant in static storage is bound and not copied into a local, if nobody owns the value.

A native move out of a tracked field leaves it uninitialised in Mojo. Both immediate and planned stores restore that field by assignment. A destructive take hidden from Mojo still requires explicit installation into vacant storage.

A store into a place that may hold an old owner takes the old value first and ends it after the store: `var old = exchangeplace(place, next)` and then the end of `old`. `fillplace` forgets the old bytes, so it stands only where the shared compiler says `FrameVacant` or where the place was vacated on every way.

A `Never` value has no local, no copy and no `^`. A `try` stands only around statements that can raise or that leave the block; otherwise the finalizer follows them.

### Constructor bodies

The receiver of a constructor is `self`. A return in the body, also one inside of a `try`, is a plain `return`. Fields that are set only on some ways lie in homes of their own until the last of them is set, because Mojo gives no end to a partly initialized `self`.
