# 3. Classes, ownership and borrows

[Design index](README.md) · [Core and Program](00-core-and-program.md) · [Functions and scalar values](02-functions.md)

A project with classes can run: construction, fields, methods, moves, copies, borrows, results with origins, and cleanup with `@drop` and `@finish`. Sections 1–6 describe verification. Sections 7–9 describe the source, lowering and publication.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| verify/subjects | What the state is about: a slot, a field of another subject, or which of two fields arrived first. One id for each, and the fields below a subject | State |
| verify/state | `Empty`, `Full`, `Maybe`, `Unfinished`, and how two of them are joined | Subjects |
| verify/ownership | The rule: what each operation does to the state, and LOCAL01, MOVE02, FIELD01, FIELD03, FIELD05. | Releases |
| verify/arrival | The release order of the fields of an unfinished object | Named owners |
| verify/release | The list of releases on one edge or before a write, MOVE02 on an edge, and FINISH02 | When an edge exists |
| verify/scopes | The slots of each scope, and those with a release in the order of release | The state |
| verify/lists | Release steps and lists, each stored once | Their order |
| verify/holdings | Reading and changing the state of a subject and its parts, and the first hole | Findings |
| verify/records | What the rule and the releases of one body share | The walk |
| verify/journal | What the rounds record: findings, exits, previous values, fills and clears. Cut back at the start of a round | Its meaning |
| verify/publish | `Facts` from the journal, with a flag for each subject that a list asks for. | Decisions |
| verify/access (not written yet) | Which places an operation reads, changes, lends or takes | Conflicts |
| verify/loans (not written yet) | What each loan depends on, and ACCESS03 and LOAN02 | What a signature promises |
| verify/origins (not written yet) | What a result may depend on, and ORIGIN02 | Inference of origins in a signature |
| flow/seeds | The changes that a visit of a loop leaves for the next one | The walk |

**What `Evidence` answers in addition**: `terminal()`, whether this is the body of a `@finish` method; `duty(type)`, one of `nothing` (implicitly copyable), `plain`, `release` and `finish`; `fieldCount(type)` and `field(type, position)` for the fields of a class; `root(origin)` and `member(origin, depth)`, the names in the source at the root of a place and of a field below it; `declaration(name)`, the whole declaration of a slot, for FINISH02. There is one object for each body. The closing brace of a block is the span of an origin with the role `closing`.

**The rule and the walk.** `Rule` gets `forget(facts, scope)`, called where control goes on outside a scope, and `mark()` and `rewind(mark)` for the journal. `take`, `give`, `leave` and `forget` receive the reports and return false if a unit of work is refused: one release list can need much work, so the charge cannot wait for its end.

**Who decides what.** Typing decides what follows from declarations: MOVE01 (the place is not owned here, `const`, `readonly`), ACCESS01, ACCESS02, FIELD02, FIELD04, FIELD06, LOAN01, DROP02, FINISH03. Verify decides what depends on the path: the codes in the table above, and DROP03 with the effects of part 8. A body with a finding of typing does not reach verify.

## 2. What a place holds

A slot, and each field of an object that is taken apart, has a state. It says which cases are possible on the paths that reach this point.

| State | Possible | Read, move, borrow |
| --- | --- | --- |
| `Empty` | there is no value | finding |
| `Full` | there is a value | allowed |
| `Maybe` | both | finding |

`Empty` and `Full` do not compare; both are below `Maybe`. A join is the union of the possible cases. This replaces the state `Ready` of part 2: a slot was ready if it is `Full`.

**An object and its fields are independent.** The state of a slot says whether the object is there. The state of a field says whether this part is there, *if* the object is there. So these two are different, also for a class with one field:

    move(x);          // x is Empty. Nothing is owed at the end.
    move(x.value);    // x is Full, x.value is Empty. The object is there and has a hole: MOVE02 at the end.

- A slot without a row is `Empty`. A field without a row is `Full`. A row with this default is removed, so equal states have equal rows, and the walk compares nothing else. A join works key by key.
- When a slot or a field becomes `Empty` or gets a new value as a whole, the rows below it are removed.
- An object has a **hole** if a field at any depth can be `Empty`. If one path moves the whole object and another one moves a field, the object is `Maybe` and the field can be `Empty`. So the hole is still seen at the end, and it is MOVE02 because of the second path.

**Rules for places**

- `Move` of a slot makes it `Empty`. A later read is LOCAL01, with the declaration of the slot.
- `Move` of a field makes a hole.
- A read, move or borrow of a place needs the slot, every field on the way, the place itself, and everything inside it. If the slot is missing, it is LOCAL01 at the root name of the place. If a part is missing, it is MOVE02 with the declaration of the field. Siblings of a hole can be used.
- A write to a field needs the slot and every field on the way, but not the field itself. It fills the hole. A write of the whole object needs that the old one has no hole, because the old one is released: `x = new Box(2)` after `move(x.value)` is MOVE02. The hole stays after this finding, so the end of the scope reports it as well.
- An edge that releases an object with a hole is MOVE02. This includes the `failed` edges: a hole has to be filled before something can fail.
- An operation is **refused** if it misses an input or a part. Then each place that it would fill or empty gets the join of what it would get and what it had, and its parts stay as they are. A result is `Maybe`. So a name that was never set is reported at each read, an owner is still lost at the end after a refused move, and a slot without a name is refused without another finding. A transfer with this rule stays monotone.
- A value of an implicitly copyable type can be moved as well. It becomes `Empty` like any other, and it has no release.

**Construction.** `Begin` starts an unfinished object: its slot is `Full` and has the mark `unfinished`, and each field has the row `Empty`. A write to a field that can be empty is a first store on the paths where it is. A constructor cannot move a field out of its object (MOVE01), so fields only arrive. `Complete` removes the mark. It needs all fields `Full`: otherwise FIELD01 for each missing field, with its declaration. A read of a field that is not `Full` is FIELD05 at the name of the field. A use of the whole object before `Complete` is FIELD03, without a related position. Lowering never joins a path on which the object is unfinished with one on which it is complete.

An unfinished object is one owner from the moment the last field is filled, not from `Complete` on. If a check after that fails, the hook of the class runs. So its release depends on what is there:

| Fields | Release |
| --- | --- |
| all `Full`, or no fields at all | the object: hook, then fields in reverse order of declaration |
| one is `Empty` | the fields that can be there, in reverse order of arrival. No hook. |
| all can be there, some are `Maybe` | `Either` with the flag of the first such field in order of declaration; each side is decided again with this field `Full` or `Empty` |

**Terminal methods.** The body of a `@finish` method has its receiver as an ordinary owned object. It cannot be moved as a whole (FINISH03, typing). On an edge out of the root scope the hook does not run and the object itself owes nothing: its fields are released one by one, in reverse order of declaration. A field that must be finished has to be `Empty` there, otherwise it is FINISH02. Every other field that can be missing is a hole as usual, so it is MOVE02. This is the behaviour of 0.2.0.

**Where a finding is.**

| Edge | Position |
| --- | --- |
| `left` | the operation that leaves. For the `Leave` at the end of a function without a result this is the closing brace. |
| `failed` | the operation that can fail |
| `completed`, the normal end of a scope | the closing brace of the block of this `Scope` |

Each edge gives at most one MOVE02: for the first owner in the order of release, with its first hole in order of declaration, from outside to inside. FINISH02 comes once for each owner on each edge. An owner with a hole is reported only for the hole. A temporary has no brace: at a `completed` edge its finding is at the operation that filled it, and at every other edge this operation is the related position.

Three differences from 0.2.0 are intended. It puts FINISH02 and FIELD01 at the normal end of a block on the opening brace, and MOVE02 on the closing one. Here all of them are on the closing brace, where the owner is lost. It also does not report a hole on a `failed` edge if the body has another finding. Here both are reported. And if two owners are not finished at one edge, it reports only the first one.

## 3. Releases

A slot has a release if its type is not implicitly copyable and it is not a loan. The order inside a scope:

1. Named owners in reverse order of declaration. A write or a move does not change this order. It is the order of the slots in the body.
2. Temporaries of a scope are released before its named owners. A temporary belongs to the scope of its full expression. Temporaries are released in reverse order of acquisition. This is the order of the last operation that fills each, in the order of the walk. A temporary that both arms of a choice fill comes after the ones inside the arms.
3. Only the fields of an open object can arrive in an order that depends on the path. See below.

The result slot has no release on a `ReturnExit`: the caller owns it. On other edges it is released in the order of its slot. A slot that a closure captured has none: the closure owns it. Inputs that are owned belong to the root scope and are declared before all locals.

| State at the edge | Step |
| --- | --- |
| `Full` | `Release` with `always` |
| `Maybe` | `Release` with `ByFlag` |
| `Empty` | none |

A type that must be finished has no release. If such a slot is `Full` or `Maybe` on an edge out of its scope, or before a write, this is FINISH02 at the operation of the edge, with the declaration of the slot. Part 4 adds the arms of a union: an arm that is known to be empty owes nothing, and `ByArm` can replace a flag.

**Before a write.** `Write.previous` is the release of what the place holds: always, by flag, or nothing. The value is ready before; then the old one is released, then the new one is stored. If the state is `Maybe`, the write is a first store on some paths.

**Flags.** A place gets a flag only if some edge or some write asks for it. `set` lists the `completed` edges of all operations that fill the place, `clear` those that empty it. A fill of the whole object also sets the flags of its fields. An operation that finds the place `Full` changes nothing. A flag has its start value whenever control enters the scope of its slot. So `Flag` has the field `scope`, and a backend resets the flag there. An owned input is there without any operation that fills it, so its flag starts as set. Without the reset an owner of the previous round of a loop would be released again:

    while (more()) { let r: R; if (test()) r = new R(); }

**Order of arrival.** For an unfinished object the fact is a set of pairs `before(x, y)`: on some path `x` and `y` are there and `x` arrived first. A write that fills `y` adds `before(x, y)` for each `x` that can be there, if `y` can be empty. A write to a field that is certainly there adds nothing: the field keeps its place, as in 0.2.0. A join is the union. The release order comes from the pairs when an edge needs it.

`order(fields, pairs)` gives a list for the fields that can be there:

1. If a field `x` is not before any other field of the rest, it is released next: always if it is `Full`, by its flag if it is `Maybe`. Of several such fields the last one in order of declaration is taken; two such fields are never there together. Continue with the rest.
2. Otherwise, if both `before(x, y)` and `before(y, x)` are in the rest: `Either` with the flag of this pair. Each side continues without the pair that is excluded there. If one of the two is not there, both sides are right.
3. Otherwise the pairs form a cycle in which each pair has one direction. On a real path the fields that are there have an order, so not all fields of the cycle are there. `Either` with the flag of the first `Maybe` field of the cycle: one side continues with this field `Full`, the other one without it.
4. A cycle of fields that are all `Full` cannot happen on a real path. It only appears on a side of step 3. The rest is released in reverse order of declaration, so that the list stays complete.

Each step removes a pair, a field or a `Maybe`, so this ends. Each step that is made charges a unit of work, because many conflicts give a large tree. Fields with a `plain` duty have no observable order, so their pairs are ignored. If the whole object is `plain`, no test for "all there" is made.

The flag of a pair says that `y` came after `x`. The operations that fill `y` set it, those that fill `x` clear it. If the field can be there already, the change has `unless` with the flag of the field. A flag exists only if a list asks for it.

In these examples `d` is still missing at the check, so the hook does not run:

    if (test) { this.a = first(); this.b = second(); }
    else      { this.b = second(); this.a = first(); }
    check();            // fails: b then a, or a then b

    if (test) this.a = first();
    this.b = second();
    this.a = third();   // an arrival only if test was false
    check();            // fails: b then a if test was true, else a then b

    if (k == 0)      { this.a = first();  this.b = second(); }
    else if (k == 1) { this.b = second(); this.c = third(); }
    else             { this.c = third();  this.a = first(); }
    check();            // no pair has two directions, and there is no common order

In the third one the pairs are `a, b`, `b, c` and `c, a`, and all fields are `Maybe`. Step 3 asks for `a`:

    a there      b there      c there: cannot happen, the list is c, b, a
                              c not there: b, a
                 b not there: a, then c by its flag
    a not there  c by its flag, then b by its flag

## 4. Loops

The state can now get worse in a loop: a move in the body makes a slot `Maybe` at its start. The walk repeats the body until a round changes nothing.

**The order of the states.** All facts are sets of possible cases, compared by inclusion: the states of section 2, the pairs of section 3, the support and `broken` of section 5. A point that no path reaches has no facts at all and is below everything. Every transfer is monotone, and each fact can grow only a finite number of times. The successors of an operation do not depend on the facts. So the rounds end, and the result does not depend on the order of the rounds.

**Results of a round.** Findings, lists of releases, exits and flags are recorded in a list. Each round of a loop first cuts the list back to its length at the start of the loop, so only the last round of each visit remains. After the walk the list is published. Nothing is filtered by operation or code: two missing fields at one `Complete` are two findings.

- On the way out of a scope its slots become `Empty` again. In part 2 this was not necessary, because an empty slot joined with a full one was not ready in any case. Here it would give `Maybe` and a flag that nothing needs. `Rule` gets `forget(facts, scope)`, called where control goes on outside the scope.

**Loops in loops.** Each round of an outer loop walks the inner loop again. If the inner loop began from its entry each time, `n` loops that each need two rounds would take `2^n` walks. It begins instead with what the previous visit has learned.

A **visit** is one walk of a loop at one static position, including the continuation if it is inside a finalizer. Only visits with the same position share a seed. For each position the walk keeps the **changes**: the rows whose value at the start of the body, after the last round, was different from the entry of that visit, with that last value. The next visit starts with

    start(key) = join(entry(key), changes(key))    if the key is in the changes
    start(key) = entry(key)                        otherwise

A key without a row in the entry has the value that section 2 gives for a missing row: `Empty` for a slot, `Full` for a field. If the entry of a visit is not reachable, the loop is not walked and the changes stay as they are. This is not the same as an entry with no rows, which is reachable and has only empty slots.

*Claim.* The rounds end with the same facts as from `entry` alone.

Let `F` be the effect of one round on the facts at the start of the body, `L(E)` the least `S` with `S = join(E, F(S))`, and `E1`, `E2` the entries of two visits at the same position, one after the other.

1. `F` is monotone. This holds for each transfer and join. For an inner loop it holds by induction over the depth: its result is `L` of its entry, and `L` is monotone.
2. `E1 ≤ E2`, by induction over the rounds of the enclosing loop. The start of its first round is below the start of its second one, because a round starts with a join of the start before. If the start of a round is below that of the next, so are all points inside, because the transfers are monotone and the successors are fixed. An unreachable entry is below every other. If the enclosing loop itself is visited again, its new start is above the last one by the same claim one level further out. The outermost loop has one visit.
3. `L(E1) ≤ L(E2)`, because `L` is monotone.
4. `start ≤ L(E2)`: for a key in the changes both parts are below it, by 3 and because `E2 ≤ L(E2)`. For another key `start = entry`.
5. `start ≥ L(E1)`: a key that is not in the changes has `L(E1)(key) = E1(key) ≤ E2(key)`. So nothing that was learned is lost.
6. Rounds that begin between `E2` and `L(E2)` stay below `L(E2)` and end in a `S` with `S = join(start, F(S)) ≥ join(E2, F(S))`. `L(E2)` is the least such state, so `S = L(E2)`.

Findings and lists come from the last round, and this round has the same facts at every point. So they are the same as well, with their order.

The changes belong to `Paths` in `flow`: `seed(changes, entry, rule)` and `changes(entry, start)`. Narrowing in typing does not use them, because a selection there can change with the state, and then `F` is not monotone.

## 5. Loans

A type has **loan positions**: the borrows in it, each with its path of fields, as `signatures/origin-paths` lists them for signatures. All elements of an array share a position. Verify gets the list from `Evidence`. A **loan** is a loan position of a slot, or of a place behind an input. Its fact is a row `Support { entries, broken }`.

- `entries` are what the loan depends on. An entry has a place, the way it is used (read or changed), and the loans it was made through. For a borrow of `x.f` this is `x.f`. For a borrow through a loan `p`, each entry of `p` gives one entry, narrowed to the same part, with `p` added to the loans it was made through.
- `broken` says that on some path a conflict happened. No operation is stored with it: a join would have to choose one, and no message needs it.

Two loans in one object are independent: after `const v = new V(x, y)` a write to `x` breaks only the loan in `v.a`, and `v.b` can still be used.

Each operation has a list of accesses: a place and one of `read`, `change`, `lend for reading`, `lend for change`, `take`. A `Move`, a release, a write over an owner and the end of a slot's scope take. An access through a loan is one access for each entry, together with the loans of this entry. It conflicts with another loan if

- the places overlap,
- one of the two is more than reading, and
- the other loan is not the one that is used and not among the loans of this entry.

The last condition is checked for each entry by itself. If a view comes from `p` on one path and from `q` on another, its use through `p` can still break `q`. This also keeps the rule monotone.

| The loan is in | On a conflict |
| --- | --- |
| a temporary that has not been taken | ACCESS03 at the access, with the place where the loan was made. The call that takes the temporary always uses it. |
| a named slot | the loan is broken. The next use is LOAN02 at the use, with the declaration of the slot. Without a next use there is no finding. |

So no analysis of later uses is necessary. A use of a loan is a read, a write or a borrow through it, a move or copy of a value that contains it, and a release whose cleanup can reach the borrow. A use of a value uses all its loan positions. Several uses give several findings, as in 0.2.0.

**The places are finite.** A path in an entry ends where a class occurs in it for the second time. The entry then stands for everything below this point. Otherwise a loop that goes from a node to the next one would make a longer path in each round.

**Overlap.** Two places overlap if one is a prefix of the other. Different fields of one object do not. Elements of a fixed array do not if both indices are constants and different; an index in a slot can be any element.

**Writes.** A write to a loan field writes through the loan, as in 0.2.0: it does not change what the loan depends on. A write of a value that contains loans installs them. Two things are checked, each by itself:

| | Rule | Finding |
| --- | --- | --- |
| The provider is replaced | The write takes the old value. Loans that depend on it are broken, whatever is stored. | LOAN02 at their next use |
| A loan is installed | Each entry of the new value must live as long as the place that receives it, or be admitted there by the declared origin. | ORIGIN02 at the value, with the place where the loan was made |

If the place is certainly one whole slot or field, the new entries replace the old ones and `broken` becomes false. If the write goes through a view that can stand for several places, or to an element, the new entries are added to each of them and `broken` stays. The second case gives more than the first, so a view with more entries never gives less.

    function put(e: mut<Editor>): void { let b = 2; e = new Editor(b); }    // ORIGIN02: b ends before e

    let e = new Editor(a);
    { let b = 2; e = new Editor(b); }    // allowed: e is a local, but b ends here and breaks the loan
    e.value = 3;                         // LOAN02

**Calls.** The result of a call that is a loan or contains loans depends on the inputs that the signature names as origins, for each loan position: on the entries of those inputs. An input that is lent for change can get new loans during the call, but only from origins that its own declaration admits. `Evidence` supplies the same numbered promises for a call and for the body that must honor them. The body of the called function is never looked at.

Expand a closed type once with `expandOrigins`. A `LoanPosition` records access, whether cleanup can reach this loan, and the number of fields from the root. Keep field positions for verification and use declaration identities for matching an origin. A hook on a containing owner can use the loan. A hook on a sibling or beyond the borrowed field cannot. An array or union combines the hidden paths at that step.

Project the signature's `ResultBinding` once per instance. Each `OriginPromise` names a result position, input, source position and access. A null result position means the result is itself a loan. A null source means the storage of the input. A carried source contributes its compatible positions according to the suffix selected by `inputDepth`, or all of them if no path was selected. The receiver is input zero for methods. Constructor promises use the field origins already recorded in the signature. Their first explicit parameter is input zero, since the object under construction is the result. Charge the work of expansion and matching at the declaration before verification.

**Inputs.** What a caller provides is a place of its own: "behind input `i`, at position `k`". A local never overlaps with it.

**Results.** Before a `ReturnExit`, each entry of the result slot must be behind an input that the declared origin of this position names. Anything else is ORIGIN02 at the operation that wrote the result: a local, a temporary, an owned input, or an input that is not named.

**Suspension** needs to know which places live across it. This is the first question about later uses, so `verify/backward` and `verify/liveness` come with part 9.

## 6. Tests

- Each row of the tables above, and each code with its position and related position from 0.2.0.
- Random bodies against a second implementation that follows every path: it executes the body with all choices up to a bound, with real owners and real loans. Every owner is released exactly once on each path, in the order that the text of the language gives. A finding exists exactly if some path reads an empty place, leaves a hole or uses a broken loan.
- The release order against the same reference with up to four fields and all orders of arrival, including the cycle of section 3 and a field that is written again.
- Nested loops with and without the changes of the previous visit give the same facts, findings and lists: a changed entry with a key that the previous visit did not have, an object with a hole on one path only, an inner loop that is not reached in one round, a loop in a finalizer (part 8). The number of walks for 20 nested loops.
- A view that comes from two loans on two paths, a provider that is replaced while its view is used later, a loan installed through a view, and two loans in one object.
- Two missing fields at one `Complete` give two findings, also after a loop.
- Classes with one field in all of these: moved as a whole and by its field, on one path or on both, refilled, and written as a whole over a hole.
- Deliberate breaks of the join, the order, the flags, the overlap and the proof of section 4.

## 7. Places and transfers in a checked body

| File | Owns | Excludes |
| --- | --- | --- |
| typing/places | Source places, roots, projections and the rights of the last step | Which fields have values |
| typing/members | Field and method selection from a class and its published header | Instance numbering |
| typing/transfers | Selection of a move, a copy or a loan for a given use | Conflicts between two uses |
| typing/construction | Constructor selection, receiver and result context | Field initialization on a path |
| typing/installation | First stores to direct readonly fields and loan fields across branches and loops | Values of other fields, conflicts |
| lowering/places | One evaluation of a root, field positions and steps through a loan | Access checks |
| lowering/transfers | Preparation of inputs, loans, moves and copies from the selected use | Selection of a grant |
| lowering/construction | Start and completion of the result object | Whether completion is legal |
| program/loans (not written yet) | Numbered loan positions of a closed type, field positions and hooks that can reach a loan | Active loans at a point |
| program/promises (not written yet) | Signature origins projected to numbered input and result positions for each instance | Body analysis |
| program/layouts | Reachable layouts, fields, hooks and cleanup parts in the program | Physical representation |

These extend the [scalar stages](02-functions.md). The same body checker, expression stack, lowering frame, demand queue and verifier serve ordinary functions, methods and constructors. A class with no type parameters has one closed type. Part 5 supplies the substitutions for an applied class.

### Source places

A place identifies storage before an operation acts on it. A local, a receiver, an object under construction or a computed value can be its root. A field projection records its base, selected field declaration, field position, referent type and content mode. Each step points back to the previous one. Construct a path in constant work per step. Walk it iteratively from the root when needed. Keep the source node of each projection. A use of a place selects an action. Selecting a field does not read the receiver as a whole.

`Bindings` supplies the declaration and field position. `Headers.component` supplies the field type. The field header supplies its content mode. A read-only or inaccessible projection cannot gain rights by grouping it or passing through another name. For direct readonly and loan fields of a constructor, typing tracks whether no path, some paths or every path has filled the field. A first store installs the cell. After a join or loop, writing a possibly filled readonly field is FIELD06 and ambiguous loan installation is LOAN01. A definitely filled mutable loan is written through. Verification checks the selected operation independently. A constructor cannot take a field out. A terminal method can.

For a loan, distinguish the cell holding the loan from the place it denotes. Installing a parameter, a local loan or a loan field writes the cell. Reading or assigning through that loan uses a `TargetStep`. A store through a mutable view can change the referent. Replacing an object that contains a loan also has to satisfy the lifetime of its destination, including the origins of a returned mutable place. Section 5 gives the two independent checks.

### Selecting the action

Resolve the callee before deciding the input modes. Each argument, including an instance receiver, carries its selected use. `supportsCopy` checks implicit and explicit copies separately. The core declarations for `move` and `copy` determine their meaning, including through imports. Neither a method name nor a spelling in the backend makes that choice.

| Use | Action |
| --- | --- |
| Value of a named place in arithmetic, a return by value, an owned argument or an ordinary initializer | Copy when implicitly copyable. Require an explicit transfer otherwise |
| Written `copy(p)` | Check explicit copy permission and preserve `Copy.written` |
| Written `move(p)` | Check that this place can be taken and use `Move`, even for a scalar |
| Fresh owned value | Hand over its temporary once |
| Read input | Lend the place for reading, pass a constant directly or lend the temporary of a computed value |
| Mutable input | Lend a writable place for change |
| Result by loan | Install the selected loan in the result slot and check its support before return |

The value of an arithmetic operand is captured before later operands run. In `x + update(x)`, where `update` changes its argument, the addition uses the original value of `x`. For `pair(x, x)` with a second parameter of type `mut<int32>`, a first parameter of type `owned<int32>` gets an independent copy. A first parameter of type `int32` borrows `x` and the second argument conflicts with it. Both cases are in the reference. A copy cannot be introduced solely to make conflicting loans disappear.

## 8. From places to operations

A prepared place has a root and a run of steps in the body pool. Evaluate a computed root once. Map fields to `FieldStep(position, type)`. Follow a stored loan with a `TargetStep(type)` exactly when the source use goes through it. A read or transfer uses the origin of that use. A `Borrow` into a named loan uses the declaration as the related site for later diagnostics.

- A simple assignment prepares its destination, evaluates the value, then writes it. It does not lend the whole destination for the duration of the value.
- A compound assignment borrows the destination for change in the scope of the full expression. Copy the old value through that temporary, evaluate the right side, compute and write through the same temporary. Only paths through the temporary use the loan. No operation takes it. The loan ends on leaving the scope. `x += x` conflicts. `x = update(x)` does not.
- For a method, evaluate the receiver before the written arguments. It is input zero of the core signature, slots and call. A static method has no receiver. Named inputs belong to the root scope in signature order. A terminal receiver is owned.
- A full expression with temporary owners or temporary loans has a scope. Install the result in its destination before leaving. For a return, write the result then leave through the return edge. The scope and the root use that same edge.

### Construction

The grammar rejects field initializers in a class declaration (SYN03). A class with fields must have a constructor (FIELD01). An explicit constructor is a callable returning an owned instance of its class. It takes its written parameters. The caller uses an ordinary direct call. Inside the constructor the result slot is the root of `this`. Start with `Begin(result, type)`. For `this.f = value` the destination is the result with the field step for `f`. While installing a loan field stop at that cell. On every normal return emit `Complete(result)` then `Leave(ReturnExit)`. An implicit return uses the closing brace. A fieldless default construction needs only `Begin` and `Complete` on its temporary at the use. No invented declaration enters the instance queue.

The last field can arrive before the `Complete` operation. The verifier decides when the object has a whole-object release. A failing edge out of construction never transfers the result to the caller.

### Publication and evidence

For each reachable class publish one layout by closed type. Use the declared order, field names, types and content modes. Reserve a drop hook in the same queue as other calls. A cleanup contains the hook and the owned parts in release order. A finish obligation stays distinct from a release. A borrowed field does not own its referent. The layout description used by verification and the one published to the backend share the same field decisions. Private checking can read the same declarations without adding layouts or hooks to the public program.

## 9. Source and target checks

Use the public project entry and real emitted modules for construction, reads and writes through methods, direct and nested projections, copied and moved arguments and returned loans. Check the source positions of access errors, a moved only field, a move repaired on both branches, a failed operation with an open hole, a temporary passed to a read input, a field backed by a shorter-lived local and a replacement through a returned view. Compare release order and counts on early returns, normal exit and failure. Retain the independent checks of section 6.

## 10. Open questions

None.
