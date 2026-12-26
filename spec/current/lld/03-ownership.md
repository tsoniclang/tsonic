# 3. Classes, ownership and borrows

[Design index](README.md) · [Core and Program](00-core-and-program.md) · [Functions and scalar values](02-functions.md)

A project with classes can run: construction, fields, methods, moves, copies, borrows, results with origins, and cleanup with `@drop` and `@finish`. Sections 1–6 describe verification. Sections 7–9 describe the source, lowering and publication.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| verify/state/subjects | What the state is about: a slot, a field of another subject, or which of two fields arrived first. One id for each, and the fields below a subject | State |
| verify/state/state | `Empty`, `Full`, `Maybe`, `Unfinished`, `Idle`, `Loose`, `Spent`, `Left`, and how two of them are joined | Subjects |
| verify/checks/ownership | The rule: what each operation does to the state, and LOCAL01, MOVE02, FIELD01, FIELD03, FIELD05. | Releases |
| verify/obligations/arrival | The release order of the fields of an unfinished object | Named owners |
| verify/releases/release | What one owner contributes to an edge, the release before a write, MOVE02 on an edge, and FINISH02 | When an edge exists |
| verify/releases/standing | For each scope the owners that are there and the list from each one to the end | What an owner contributes |
| verify/state/returns | Which slot a return gives to the caller, and what stored the results that wait | When a result is released |
| verify/state/scopes | The slots of each scope, and those with a release in the order of release. Read the operations once from the end. The first fill seen for a slot gives its last filler. Record temporaries there, reversing the slots of a multiple result too, then named slots in reverse declaration order. | The state |
| verify/places/lists | Release steps and lists, each stored once. A list is a step in front of another list | Their order |
| verify/obligations/holdings | Reading and changing the state of a subject and its parts, and the first hole | Findings |
| verify/places/records | What the rule and the releases of one body share | The walk |
| verify/places/journal | What the rounds record: findings, exits, previous values, fills and clears. Cut back at the start of a round | Its meaning |
| verify/releases/publish | `Facts` from the journal, with a flag for each subject that a list asks for. | Decisions |
| verify/state/storage | The regions and cells of one body: types, shared cells below arrays and unions, where a path stops | Loans |
| verify/state/inside | The places that a loan from a call can refer to, and the cells in them | Which types fit |
| verify/state/entries | One thing that a loan depends on: a region, the access and the way to it. The set of places reached by these ways and how to add a distinct end | How they are stored |
| verify/state/supports | Cells, entries and supports, each stored once | What an operation does |
| verify/places/access | The regions that a place reaches, and the loans that an access breaks | Findings |
| verify/places/pins | What a pin ends, and how it holds its place | Accesses, findings |
| verify/state/makers | Which operation has made a loan, if several could, and which of them is broken | Findings |
| verify/places/uses | Whether a loan can be used, and which loan is the cause | Findings |
| verify/obligations/blame | The findings for a loan that cannot be used, also at the end of a scope: ACCESS03 and LOAN02 | Accesses |
| verify/obligations/installing | Puts the loans of a value into the cells of the place that gets it | What an operation does |
| verify/places/supply | The loans that a call, an array, a closure or an interface value takes over from its inputs | Accesses |
| verify/places/origins | What a written value may depend on: ORIGIN02 | Inference of origins in a signature |
| verify/obligations/closing | What the end of a scope, and a return that waits, do to the loans | Operations |
| verify/checks/loans | The rule: what each operation does to the loans | The state of owners |
| verify/places/spares | The copies that calls get for their inputs, and which of them nothing needs | Whether an access is allowed |
| verify/state/arms | Which temporaries hold no loan in one arm of a choice, and whether two views have an arm in common | The state of owners |
| verify/places/conditions | For each choice: whether an arm can be reached, and what the tests before it leave there of the value in a place | How long that lasts |
| verify/obligations/known | What is known about a value that an operation puts into another place, also about the fields of an object, and what stays known of a place that somebody else can write | The state of the walk |
| verify/state/remainder | The arms of a union that nobody has to finish, and what their release does | When a release runs |
| verify/obligations/quiet | Which operations have nothing to do with loans, from the body, evidence and inputs of the course | The state of the walk |
| verify/releases/handover | What one body does to the whole of what a caller has lent: writes, and calls that get it. DROP03 and FINISH03 | Calls of calls, which are in [verify/places/demands](06-closures.md) |
| verify/obligations/unfinished | A value that somebody has to finish is put into shared storage or a closure ([open ownership](05-generics.md#open-ownership)) | An object behind an interface, which `program/templates/groups` checks |
| flow/regions | Places as paths from a root, whether two of them overlap, and which ones a change reaches. Also used by `typing/rows/paths` and `instances/members` | Types and declarations |
| flow/seeds | The changes that a visit of a loop leaves for the next one | The walk |

**What `Evidence` answers in addition**: `terminal()`, whether this is the body of a `@finish` method; `duty(type)`, one of `nothing` (implicitly copyable), `plain`, `release` and `finish`; `armCount(type)` and `arm(type, position)` for the arms of a union; `fieldCount(type)` and `field(type, position)` for the fields of a class; `loanCount(type)`, `loan(type, position)` and `loanField(type, position, depth)` for the loan positions, and `openLoans(type)`, whether only an instance knows which loans a caller has put into such a value; `promiseCount` and `promise` for the origins that a call target declares, `ownPromiseCount` and `ownPromise` for those of this body; `index(constant)`, the value of a constant index; `fits(place, seen)` and `placing(outer, seen)` for places *somewhere inside*, and `lasting(type)`, whether what is in such a value can be there after every loan; `hook()`, whether this is the body of a `@drop` method; `routine()`, the whole declaration of the function; `replaces(target, input)` for a target without a body; `root(origin)` and `member(origin, depth)`, the names in the source at the root of a place and of a field below it; `declaration(name)`, the whole declaration of a slot, for FINISH02. There is one object for each body. The closing brace of a block is the span of an origin with the role `closing`.

**Inputs of operations.** Each `Course` reads the slots of each operation once with `core/bodies/inputs`. Each operation has a run in one list, in evaluation order, including repeated slots and the same indications of a taken value and of an address as in a single read. Conditions, ownership, loans, suspension and their findings read these runs by operation id. They last only for that walk. A rule gets the count and each input as values before changing its own state. A reader of individual operations reuses its working list.

**The rule and the walk.** `Rule` gets `end(key)`, `quit(facts, scope)` and `forget(facts, scope)` for the end of a scope (section 4), and `mark()` and `rewind(mark)` for the journal. `take`, `give`, `leave`, `quit` and `forget` receive the reports and return false if a unit of work is refused: one release list can need much work, so the charge cannot wait for its end.

**Work of the rule for owners.** The walk charges one unit for each visit of an operation, and one for each scope that an edge leaves. The rule charges the rest, one unit for each subject that it looks at or changes:

- an operation that takes, fills or tests a whole subject: the known parts below this subject, and not those beside it. A field without parts costs nothing more than the operation.
- `Begin`: the fields of the object. An arrival in an unfinished object: its fields, because each one can have arrived before.
- an edge out of a scope: each owner that is looked at, for one that is there also its parts, and each list that is made again (section 3).
- `forget`, at the normal end of a scope: its slots and their parts. An edge that leaves the scope does not touch them.
- the order of arrival: see below.

`Subjects` keeps the number of known parts below each subject, so a charge is made before the work and costs no walk itself.

A refused local declaration still binds the name. Locals records that declaration without a slot. A later read propagates the failed expression. A read before the declaration still gives LOCAL01.

A local loan has to outlive its initializer. Typing follows owned projections and direct origins of returned loans back to the storage that supports them. If any such path ends at a temporary it gives LOAN01 there, even if the local has no reads. A temporary can still be lent to an immediate reader. The verifier checks the actual loans carried inside values and their validity at use.

**A written `null` can be lent for reading**, as a constant of the program can: it has no parts, and nobody owns it. So `return null;` is right for a result `borrow<V | null>`, also as one side of a choice, and `null` can be the value of a local `borrow<V | null>`. Only `null` itself is lent like this. An owned value, another temporary, or a map that is a temporary does not live longer by this rule, and `null` is never lent for change. The origin of such a result is that of its declaration, whether it is `null` or not. So the caller cannot change `m` while it uses the result of `find(m: Map<string, V>, k: string): borrow<V | null, m>`. A loan is not a part of a union: `borrow<V> | null` and `mut<V> | null` are SIG08, and for the first one the finding says to write `borrow<V | null>`.

**Who decides what.** Typing decides what follows from declarations: MOVE01 (the place is not owned here, `const`, `readonly`), ACCESS01, ACCESS02, FIELD02, FIELD04, FIELD06, LOAN01, DROP02, FINISH03. Verify decides what depends on the path: the codes in the table above, and DROP03 with the effects of part 8. A body with a finding of typing does not reach verify, except for a constructor whose only findings are refused stores of readonly fields: the rest of it is still checked (section 2, construction).

## 2. What a place holds

A slot, and each field of an object that is taken apart, has a state. It says which cases are possible on the paths that reach this point.

| State | Possible | Read, move, borrow |
| --- | --- | --- |
| `Empty` | there is no value | finding |
| `Full` | there is a value | allowed |
| `Maybe` | both | finding |
| `Idle` | there is a value, and it is in an arm of its union that owes nothing | allowed |
| `Loose` | there is a value, and it is in an arm of its union that nobody has to finish. It can have a release | allowed |
| `Spent` | there is no value, or one as in `Idle` | finding |
| `Left` | there is no value, or one as in `Loose` | finding |

Two questions make a state: whether there can be no value, and what a value that is there can need at most: nothing, a release, or somebody who finishes it. A join is the union of the possible cases, so it takes the larger answer to each question. What somebody has to finish on one path is still owed after the join. This replaces the state `Ready` of part 2: a slot was ready if it is `Full`.

**An object and its fields are independent.** The state of a slot says whether the object is there. The state of a field says whether this part is there, *if* the object is there. So these two are different, also for a class with one field:

    move(x);          // x is Empty. Nothing is owed at the end.
    move(x.value);    // x is Full, x.value is Empty. The object is there and has a hole: MOVE02 at the end.

- A slot without a row is `Empty`. A field without a row is `Full`. A row with this default is removed, so equal states have equal rows, and the walk compares nothing else. A join works key by key.
- When a slot or a field becomes `Empty` or gets a new value as a whole, the rows below it are removed.
- An object has a **hole** if a field at any depth can be `Empty`. If one path moves the whole object and another one moves a field, the object is `Maybe` and the field can be `Empty`. So the hole is still seen at the end, and it is MOVE02 because of the second path.

**What the arm of a union needs.** The type of an owner says what a value of it can need at most. For a union that has an arm that somebody has to finish, the state says more, because the value is often known to be in another arm:

    if (row === null) return;                        // row is Idle on this way: nothing is owed
    finish(move(row));                               // here it is still owed

    this.slot = null;                                // this.slot is Idle
    this.slot = new Tx();                            // replaces nothing. From here on it is owed

    if (is<Tx>(x)) move(x).end();                    // x: Tx | K, and K has a @drop hook
                                                     // on the other way x is Loose: K is released at the end

An `Idle` owner can be read, lent, moved and overwritten, and its end does nothing. A `Loose` owner is released as every other value: at the end of its scope, before a write, and on an edge that closes a task, with a flag if it is not there on every path. Neither of them gives FINISH02. This is known, and only for an owner whose type has something that somebody has to finish:

| Where it comes from | What is known |
| --- | --- |
| a value that goes into a union (`Widen`) | what the type of the value needs. For a union with fewer arms or a value of the same type also its own state |
| a move, and a write of such a value | what was known where the value was. For an object with fields this holds for each field |
| a constant | nothing is owed |
| an arm of a choice | the most that one of the arms of the union needs that the condition leaves there, see below. The state before counts as well if it says less |
| anything else that fills the place: an input, a result of a call, an item, a part of a value that was taken apart | what the type says |

| What ends it | |
| --- | --- |
| a new value | its own knowledge |
| a loan for change of the owner, or of an object around it, from where the loan [begins](#a-loan-that-waits) | what the type says, because the other side can store another value. A loan of a part of the arm, or of the arm itself, ends nothing: it cannot change to another arm |
| a join with another path | the larger answer |

- This holds for a slot and for each field of an object that has a state, also while the object is under construction.
- A place without a state is an element of a list, a part of an arm, or what a loan refers to. For the write to such a place, `Write.view` says what the checker knows of the old value, and that decides what is owed. So after `if (this.tx === null)` in a method with `this: mut<H>`, `this.tx = new Tx();` replaces nothing.
- A field that owes nothing does not discharge its object. If the type of the object has something that somebody has to finish, the object is moved to somebody who does that, or ended by its `@finish` method.
- A finding for the other way does not change, because the value is still owed there.
- **What a release of a `Loose` value runs** is not what its type can run. `verify/state/remainder` lists the arms that nobody has to finish. Their hooks, and whether a function or an interface value is in them, decide whether the release can fail ([part 8](08-failure.md)) and what it does on which thread ([part 9](09-concurrency.md)). `Release` names the place and the whole type. The arm that is there decides at run time, as for every other union, and the arm that has to be finished is never there.

**What a condition says.** The rule is in [RESOURCES](../RESOURCES.md#a-union-with-a-mandatory-member): the duty has the same knowledge as the type. Typing keeps the true and the false way of a condition apart until the branch that asks for it (`Fork` in `typing/context/narrowing`). In core a condition is a tree of choices that write a temporary, and after such a choice the state of the walk is that of both ways together. So `verify/places/conditions` keeps for the answer of a condition what typing keeps: for each of the two ways, whether control can get there, and a list of places with what the value in them can need at most.

    t1 = Test(w, null)                    // t1: yes { w: nothing }, no { }
    Choose(t1) { t2 = b } { t2 = false }  // t2: yes { w: nothing }, no { }
    Choose(t2) { return } { }             // the return owes nothing for w, the other arm does

| Operation | The two ways of its result |
| --- | --- |
| `Test` of a place that has a state | what the arms need that `Test.view` still allows and that the answer leaves. No entry if one of them has to be finished |
| `Not` | those of the operand, exchanged |
| `Write` of an answer to a slot without a name | the same |
| `Write` of the constant `true` or `false` to such a slot | one way without an entry. Control cannot get to the other one |
| `Choose` whose arms write the same slot | for each way of the result the join over both arms: what the condition says on the way into the arm, without the places that the arm changes, and what the arm says about its own answer |
| a `Choose` with an arm that does not end | the ways of the other arm |
| anything else | nothing is known, and control can get to both |

- Typing and verify each compute this. Typing claims which type a place has on a way, and verify proves the duty from core without asking typing. The made conditions of [part 12](12-cases.md#programs-that-are-made) compare the two.
- Both entries hold if a way goes through two tests. A join keeps a place only if both sides have it, with the larger need.
- An arm changes a place if it moves it, writes it, or if a loan for change of it [begins](#a-loan-that-waits) there, or the same for an object around it or a part of it.
- An answer is followed only until the next operation. A slot with a name is no answer. Both are as in typing: `const q = w === null; if (q) …` narrows nothing.
- `Forward` asks at each `Choose` which arms can be reached, for every rule. A constant is one case of that. `fail` has the result `never`: in `if (a || fail()) { return; }` nothing follows, and typing sees that as well.
- `Ownership.enter` gives each place of the list its state in the arm.
- One pass over the body finds this before the walk, at the first choice that is not constant. It charges one unit for each operation, and one for each entry that it compares or copies.
- `verify/state/arms` needs none of this. It asks about a temporary, whose value nobody reads after the choice that tests it. A local with a loan needs no knowledge of the arm, because its loans end with its last use.

| Condition | Yes: type, duty | No: type, duty |
| --- | --- | --- |
| `w === null`, `!!(w === null)`, `is<K>(w) \|\| w === null` | no `Tx`, none | `Tx`, owed |
| `w !== null`, `!(w === null)`, `is<Tx>(w)` | `Tx`, owed | no `Tx`, none |
| `w === null && b`, `b && w === null`, `f() && w === null`, `(b \|\| c) && w === null` | no `Tx`, none | `Tx`, owed |
| `!(w !== null \|\| b)`, `!is<Tx>(w) && b`, `b && (c && w === null)`, `(w === null \|\| is<K>(w)) && b` | no `Tx`, none | `Tx`, owed |
| `w !== null \|\| b`, `b \|\| w !== null` | `Tx`, owed | no `Tx`, none |
| `w === null \|\| b`, `is<Tx>(w) && b`, `!(b && w !== null)` | `Tx`, owed | `Tx`, owed |
| `w !== null && is<K>(w)`, `(w === null && b) \|\| (is<K>(w) && c)` | no `Tx`, none | `Tx`, owed |
| `b ? w === null : false`, `w === null ? b : false`, `w === null && (d ?? false)` | no `Tx`, none | `Tx`, owed |
| `(w === null) === true`, `yes(w)`, a name for a test | `Tx`, owed | `Tx`, owed |

Here `w` is a `Tx | K | null`, `b` and `c` are truth values, and `d` is a `boolean | null`. The programs of `test/escapes/unions/conditions.mjs` ([part 12](12-cases.md#programs-that-are-made)) build conditions of these forms at random and ask both questions about both ways.

**Rules for places**

- `Move` of a slot makes it `Empty`. A later read is LOCAL01, with the declaration of the slot.
- `Move` of a field makes a hole.
- A union has one state. So its payload can be moved as a whole, but a part of the payload cannot, because it would leave a hole that nobody knows: with `x: C | null`, `move(x.field)` is MOVE01 after `x !== null`, like `move(a[0].field)`. Typing decides this ([part 4](04-unions.md)).
- A read, move or borrow of a place needs the slot, every field on the way, the place itself, and everything inside it. If the slot is missing, it is LOCAL01 at the root name of the place. If a part is missing, it is MOVE02 with the declaration of the field. Siblings of a hole can be used.
- A write to a field needs the slot and every field on the way, but not the field itself. It fills the hole. A write of the whole object needs that the old one has no hole, because the old one is released: `x = new Box(2)` after `move(x.value)` is MOVE02. The hole stays after this finding, so the end of the scope reports it as well.
- An edge that releases an object with a hole is MOVE02. This includes the `failed` edges: a hole has to be filled before something can fail.
- An operation is **refused** if it misses an input or a part. Then each place that it would fill gets the join of what it would get and what it had, and its parts stay as they are. A result is `Maybe`. So a name that was never set is reported at each read, and a slot without a name is refused without another finding. A refused move takes nothing: after `move(pair)` with a hole in `pair` the hole can still be filled, without another finding. A move with this rule is not monotone where it is refused. That can only change what else is reported in a body that is refused already.
- A value of an implicitly copyable type can be moved as well. It becomes `Empty` like any other, and it has no release.

**Construction.** An unfinished object cannot be used as a whole (FIELD03). One use is allowed: after the last field was written on every path, a method can be called, `this.data = 2; this.read(); this.add(1);`. It can change its receiver, because the object has everything that a method can rely on. The operation is a `Borrow` with the role of a receiver. Before the last field, or if only one of two joined paths has written it, the call is FIELD03. As an argument the object is FIELD03 at any time. The related site of a refused receiver is the name of the method. `Begin` starts an unfinished object: its slot is `Full` and has the mark `unfinished`, and each field has the row `Empty`. A write to a field that can be empty is a first store on the paths where it is. A constructor cannot move a field out of its object (MOVE01), so fields only arrive. `Complete` removes the mark of a temporary. The result of a constructor keeps it until the body is left. `Complete`, and an edge of a return out of the root scope, need all fields `Full`: otherwise FIELD01 for each missing field, with its declaration. For the return the finding is at the `Leave`, also if a finalizer runs in between: `try { return; } finally { this.x = 1; }` is a complete object. A read of a field that is not `Full` is FIELD05 at the name of the field. A use of the whole object while it has the mark is FIELD03, without a related position. Lowering never joins a path on which the object is unfinished with one on which it is complete.

A refused readonly installation gives FIELD06. Leave that store out of the body passed to verification. For example, in `if (b) this.x = 1; this.x = 2;` the second store can overwrite a readonly field. Without it, the path with `b` false reaches the closing brace without a value for `x`, so it also gives FIELD01. This body cannot be published.

An unfinished object is one owner from the moment the last field is filled, not from the end of the construction on. If a check after that fails, the hook of the class runs. So its release depends on what is there:

| Fields | Release |
| --- | --- |
| all `Full`, or no fields at all | the object: hook, then fields in reverse order of declaration |
| one is `Empty` | the fields that can be there, in reverse order of arrival. No hook. |
| all can be there, some are `Maybe` | `Either` with the flag of the first such field in order of declaration; each side is decided again with this field `Full` or `Empty` |

**Terminal methods.** The body of a `@finish` method has its receiver as an ordinary owned object. It cannot be moved as a whole (FINISH03, typing). On an edge out of the root scope the hook does not run and the object itself owes nothing: its fields are released one by one, in reverse order of declaration. A field that must be finished has to be `Empty` there, otherwise it is FINISH02. Both the effect walk and the ownership check use the declared finish duty of an owned field, so moving a finish arm of a union leaves the other arms subject to release and any error from that release reaches the caller. Every other field that can be missing is a hole as usual, so it is MOVE02. This is the behaviour of 0.2.0.

**Where a finding is.**

| Edge | Position |
| --- | --- |
| `left` | the operation that leaves. For the `Leave` at the end of a function without a result this is the closing brace. |
| `failed` | the operation that can fail |
| `completed`, the normal end of a scope | the closing brace of the block of this `Scope` |

Each edge gives at most one MOVE02: for the first owner in the order of release, with its first hole in order of declaration, from outside to inside. FINISH02 comes once for each owner on each edge. An owner with a hole is reported only for the hole. A return whose value was refused has no findings on its `left` edges: control does not leave with a value that is not there. Its result slot is not `Full`, which shows this. So `return move(sheet);` with a hole in `sheet` is one MOVE02, at `sheet`. A temporary has no brace: at a `completed` edge its finding is at the operation that filled it, and at every other edge this operation is the related position.

An assignment has two positions. `Evidence.span` is the whole assignment without the semicolon, for a value that is lost by it (FINISH02). `Evidence.place` is its destination, for everything that is wrong with the way to it (MOVE02, LOAN02, ACCESS03). For any other operation both are the same.

Three differences from 0.2.0 are intended. It puts FINISH02 and FIELD01 at the normal end of a block on the opening brace, and MOVE02 on the closing one. Here all of them are on the closing brace, where the owner is lost. It also does not report a hole on a `failed` edge if the body has another finding. Here both are reported. And if two owners are not finished at one edge, it reports only the first one.

## 3. Releases

A slot has a release if its type is not implicitly copyable and it is not a loan. The order inside a scope:

1. Named owners in reverse order of declaration. A write or a move does not change this order. It is the order of the slots in the body.
2. Temporaries of a scope are released before its named owners. A temporary belongs to the scope of its full expression. Temporaries are released in reverse order of acquisition. This is the order of the last operation that fills each, in the order of the walk. A temporary that both arms of a choice fill comes after the ones inside the arms.
3. Only the fields of an open object can arrive in an order that depends on the path. See below.

The result slot that a `ReturnExit` names has no release on this edge: the caller owns it. On other edges a result slot is released in the order of its slot. A slot that a closure captured has none: the closure owns it. Inputs that are owned belong to the root scope and are declared before all locals.

| State at the edge | Step |
| --- | --- |
| `Full`, `Loose` | `Release` with `always` |
| `Maybe`, `Left` | `Release` with `ByFlag` |
| `Empty`, `Idle`, `Spent` | none |

A value that must be finished has no release. If a slot of such a type is `Full` or `Maybe` on an edge out of its scope, or before a write, this is FINISH02 at the operation of the edge, with the declaration of the slot.

**Lists by scope.** Count the slots of each scope and lay their runs side by side. Fill each run in release order and record each slot’s rank in it. Filter these runs in order for the owners and for the slots whose release uses loans. Each of those lists also has one run per scope, possibly empty. A scope needs a chain of contributions only from its first pending owner.

**Only what has changed.** A scope with many owners can have many exits, and most owners have the same state on all of them. `verify/releases/standing` keeps for each scope the owners that contribute something, with the list from each one to the end of the scope. For an edge out of the scope:

1. `flow/facts` has a log of the keys that were changed, by a rule, a join or an undo. The owners in it since the last time are looked at again. So are those that have a value and contribute nothing, as a result that is given to the caller, and those whose contribution depends on the edge or is a finding: a value with a hole, an unfinished object, a type that must be finished, and the receiver of a `@finish` method.
2. They are looked at in the order of release, so the findings are the same as if all owners were looked at.
3. The lists are made again from the last owner in the order of release whose contribution is another one, up to the first owner. The lists behind it stay.

Only an owner that is looked at, and a list that is made again, charge work. An owner that is `Empty` and was so before costs nothing. A `released` edge of a return releases only the result. It does not use what is kept, and does not change it.

    const a = open(1);      // edge of open(1): nothing
    const b = open(2);      // looks at a, and makes the list a
    const c = open(3);      // looks at b, and makes the list b, a. `a` is not looked at.

**Before a write.** For a `Write`, `OperationFacts.previous` gives the list of releases for the old value. The release can be unconditional, depend on a flag or be absent. The value is ready before; then the old one is released, then the new one is stored. If the state is `Maybe`, the write is a first store on some paths.

**Flags.** A place gets a flag only if some edge or some write asks for it. `set` lists the `completed` edges of all operations that fill the place, `clear` those that empty it. A fill of the whole object also sets the flags of its fields. An operation that finds the place `Full` changes nothing. A flag has its start value whenever control enters the scope of its slot. So `Flag` has the field `scope`, and a backend resets the flag there. An owned input is there without any operation that fills it, so its flag starts as set. Without the reset an owner of the previous round of a loop would be released again:

    while (more()) { let r: R; if (test()) r = new R(); }

**Order of arrival.** This is about fields that can be released, also as `Loose`. For an unfinished object the fact is a set of pairs `before(x, y)`: on some path `x` and `y` are there and `x` arrived first. A write that fills `y` adds `before(x, y)` for each `x` that can be there, if `y` can be empty. A write to a field that is certainly there adds nothing: the field keeps its place, as in 0.2.0. A join is the union. The release order comes from the pairs when an edge needs it.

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

**The order of the states.** All facts are sets of possible cases, compared by inclusion: the states of section 2, the pairs of section 3, the support and `broken` of section 5. A point that no path reaches has no facts at all and is below everything. Every transfer that is not refused is monotone, and each fact can grow only a finite number of times. The successors of an operation do not depend on the facts. So the rounds end, and the result does not depend on the order of the rounds. In a body that is refused, only what else is reported can depend on it (section 2).

**Results of a round.** Findings, lists of releases, exits and flags are recorded in a list. Each round of a loop first cuts the list back to its length at the start of the loop, so only the last round of each visit remains. After the walk the list is published. Nothing is filtered by operation or code: two missing fields at one return are two findings.

- On the way out of a scope its slots become `Empty` again. In part 2 this was not necessary, because an empty slot joined with a full one was not ready in any case. Here it would give `Maybe` and a flag that nothing needs. A scope can have many exits and many slots, so an edge does not empty them one by one. `end(key)` gives the `Scope` operation of the slot that the key belongs to, and `flow/facts` keeps its position. A `Scope` comes after everything in it. So at a join behind an operation `p` all keys whose scope ends before `p` are gone, and the join leaves them out:

      while (more()) {                  // the loop is p
          const a = open(1);            // the scope of `a` ends before p
          if (test()) continue;         // the join at the step has no row for `a`
      }

  The handler of a `Protect` has a scope of its own, with the error in it. For the join at the handler only the keys of the protected body are gone.
- `quit(facts, scope)` is called where an edge goes on outside the scope. The rule for loans breaks there what still refers into the scope. `forget(facts, scope)` is called at the normal end, where the same facts go on. It does the same and also removes the rows of the scope.

**Loops in loops.** Each round of an outer loop walks the inner loop again. If the inner loop began from its entry each time, `n` loops that each need two rounds would take `2^n` walks. It begins instead with what the previous visit has learned.

A **visit** is one walk of a loop at one static position, including the continuation if it is inside a finalizer. Only visits with the same position share a seed. For each position the walk keeps the **changes**: the rows whose value at the start of the body, after the last round, was different from the entry of that visit, with that last value. The next visit starts with

    start(key) = join(entry(key), changes(key))    if the key is in the changes
    start(key) = entry(key)                        otherwise

A key without a row in the entry has the value that section 2 gives for a missing row: `Empty` for a slot, `Full` for a field. If the entry of a visit is not reachable, the loop is not walked and the changes stay as they are. This is not the same as an entry with no rows, which is reachable and has only empty slots.

*Claim.* The rounds end with the same facts as from `entry` alone.

Let `F` be the effect of one round on the facts at the start of the body, `L(E)` the least `S` with `S = join(E, F(S))`, and `E1`, `E2` the entries of two visits at the same position, one after the other.

1. `F` is monotone. This holds for each join and for each transfer that is not refused. A body with a refused transfer has a finding, and only the choice of its further findings depends on the order. For an inner loop it holds by induction over the depth: its result is `L` of its entry, and `L` is monotone.
2. `E1 ≤ E2`, by induction over the rounds of the enclosing loop. The start of its first round is below the start of its second one, because a round starts with a join of the start before. If the start of a round is below that of the next, so are all points inside, because the transfers are monotone and the successors are fixed. An unreachable entry is below every other. If the enclosing loop itself is visited again, its new start is above the last one by the same claim one level further out. The outermost loop has one visit.
3. `L(E1) ≤ L(E2)`, because `L` is monotone.
4. `start ≤ L(E2)`: for a key in the changes both parts are below it, by 3 and because `E2 ≤ L(E2)`. For another key `start = entry`.
5. `start ≥ L(E1)`: a key that is not in the changes has `L(E1)(key) = E1(key) ≤ E2(key)`. So nothing that was learned is lost.
6. Rounds that begin between `E2` and `L(E2)` stay below `L(E2)` and end in a `S` with `S = join(start, F(S)) ≥ join(E2, F(S))`. `L(E2)` is the least such state, so `S = L(E2)`.

Findings and lists come from the last round, and this round has the same facts at every point. So they are the same as well, with their order.

The changes belong to `Paths` in `flow`: `seed(changes, entry, rule)` and `changes(entry, start)`. Narrowing in typing does not use them, because a selection there can change with the state, and then `F` is not monotone.

## 5. Loans

Loans have a walk of their own, after the one for ownership: the rule `Loans` with `Forward`, `Facts` and `Merge` as in section 4. The two rules ask each other nothing. A slot is **quiet** if its value has no loans and it is an owner, or an input or a capture that is lent for reading. Nothing in the body can break the loan of such an input, because a change through it is impossible and a change through another input does not touch it. Only a suspension breaks it, so in a task and in a sequence no loan is quiet. A body in which every slot is quiet skips the second walk. The body of a `@finish` method never does. A body with findings of the first walk gets the second one as well, and both report.

In a body with other slots the walk skips an operation if it can complete, it transfers, computes or builds a value and every slot that it reads or fills is quiet and never the root of a `Borrow` or a `Pin`. No loan refers to such a slot, so the operation can neither use nor break one. The walk still charges one unit for its visit. If the body has a protected region or an owner whose release uses loans, an operation that can fail is not skipped, because its error needs the state of the loans.

### What is stored

A **region** is a place as a path from a root: `flow/regions` has a tree of them. A root is a slot. The steps are a field, a field that several members of a union have, an element with a known index, an element with an unknown index, `inside`, which is any place in a region or behind it (see below), and `target`, which is what a loan refers to if the caller has provided it. An `ArmStep` is no step: a union and its active arm are the same region. Two regions **overlap** if no step on the common part of their paths is proved different. Different fields and different known indices are. So are two shared fields with different names. A shared field and a field below the same union are different if no row of the shared step has the member of this field with its position. A row with an open position stands for every field of its member. A field below a union belongs to one member, so the fields of two members at one position are different too.

A type has **loan positions**: the borrows in it, each with its path of fields, as `types/relations/origin-projection` lists them. A function value and an interface value have one position, because they can hold loans. Everything below a list, an array, a map or a union shares one position. The formed type decides this for inputs, results and fields. If a union has only one member after normalization, use the positions of that member, including its field names in an explicit origin map. For example, the loan of `Mark.log` is still at `log` in `Mark | never` and `Mark | Mark`. A **cell** is a region that holds a loan: a slot or a field with a loan as its content, or an array or a union that has loans inside. Cells are the keys of the walk.

`program/loans/positions` lists the positions of each closed type once. Most types have none, and that is decided first: a type holds a loan if it is a function or an interface value, if a path of its layout ends at a loan, or if the actual type at the end of another path, an arm or an element holds one. Which paths end at a loan and which at a type parameter, says the layout of the class ([part 1](01-source-to-signatures.md)). The answer is kept for each type on the way, so each type looks at its own paths once, and `n` types that contain each other, like `Box<Box<Box<int32>>>`, cost `n` steps and not `n²`. A type can contain itself by way of an array without elements, as `Tree<F>` with a field `F<Tree<F>>` does for `type None<T> = T[0]`. The types of such a cycle reach each other, so they get their answer together, from the first of them that was begun. Every other way back to a type ends before: a `@reference` class has no paths, because its storage keeps no loan, and a class that contains itself by value is SIG06. Only a type that holds a loan is expanded into positions. That costs the length of all its paths, which is the size of the answer.

The fact of a cell is a `Support { entries, breaks }`.

- An **entry** is one thing that the loan depends on: a region, whether it is read or changed, and the **way**: the set of cells through which the loan was made. For a borrow of `x.f` the region is `x.f` and the set is empty. For a borrow of `p.f` through a loan `p`, each entry of `p` gives one entry: its region with the step `f`, and its set with `p`. It also says whether the release of the closure that holds the loan uses it ([closures](06-closures.md), section 9).
- A way also has the cells that the loan **needs**: their loans must not be broken when it is used. These are all of the set, unless a place was left out because of its `view` (see below).
- `breaks` are the operations that have ended the loan. If there are none, it can be used. A loan that is broken already is not broken again.

Entries, sets and supports are stored once, so a fact is an id. Two paths join by the union of both parts. Entries with the same region and the same access are one entry, whose set is the union of their sets: a broken way breaks the loan, whichever way it is. So a loan that goes through `n` choices of the same variable has one entry and not one for each way.

The pairs whose cells can outlive their root are linked by the scope of the root, in the order in which they were found. Empty scopes need no separate list. To follow a loan, check the loans of a place or install a result, gather cells into working lists of the walk and use them before the next gathering. Keep their order and repetitions, including those of several positions in one cell. The same visits count towards the work of the operation.

Most uses find nothing broken. `verify/places/access` keeps a list of the cells in open scopes whose loans have been broken. If none of them is broken now, a use ends there. Otherwise the use follows the sets, each cell once, and looks for the nearest cause only if it has reached a broken loan.

A cell behind an input that nothing has written holds what the caller put there: one entry with the `target` of the cell. So nothing is listed at the start of a body.

**Open types.** The definition of something generic is checked with its type parameters. A type parameter, or its application `F<T>`, has one loan position, as an interface value has, and `LoanPosition.open` says that its type is open. A record, a class, a list or a union with such a part has a position for it, or shares the one of its container. A shared position is open if no part of it is certain to hold a loan. A finding in a definition has to hold for every type argument, so two things are not said there:

- What the caller has put into an open position is not known. Its cell has no entry until this body puts one there. The instance asks about the loans of the caller.
- An origin leads into an open position of a result only if the source is open too, and each type parameter that can hold the loan there can hold it in the result. `(t: owned<T>): T[]` gives the loans on. `(key: string): T` and `(f: owned<() => T>): T` do not, because `T` can be `int32`. `OriginPromise.certain` is the answer, and `program/loans/positions` finds it. A call leaves out what is not certain. The body itself may give back everything that its origins name, and an origin that is not certain still says that the function keeps nothing.

What this body puts there is known for every type: if a function lends a place of the type `V` in a `T`, then the `T` has this place.

    class V { f: () => int32; … }
    function run<T>(t: mut<T>, g: (t: mut<T>) => mut<V, t>): void { const n = …; g(t).f = () => n.value; }    // ORIGIN02 at the arrow

This is the answer for a class in place of `T`. `test/escapes/open/types.mjs` compares the two, and an instance with this class ([part 12](12-cases.md)).

**The regions are finite.** A step below what a loan refers to ends at the third object of the same class on one path. What a loan refers to below it is *somewhere inside* of it (next paragraph). A place that the source writes field by field from a slot is not cut.

**Somewhere inside.** A signature says from which input a loan in the result comes, and not from which place in it. So the entry of such a loan is the region of the input with the step `inside`: a place in this region, or behind a loan that is in it, at an unknown depth. The step has the depth of its region, as a half has. Such a region overlaps everything that its region overlaps, and it is never exact.

    class Holder { n: int32; f: (() => int32)[]; get(this: mut<Holder>): mut<(() => int32)[]> { return this.f; } }
    h.get().add(() => n.value); return move(h);    // ORIGIN02 at `move(h)`, with the declaration of `n`

The type of the loan limits the places when somebody goes through the loan. `verify/state/inside` finds them: all regions that can be meant, which are the region itself and what the loans inside of it refer to, also through other loans, and in each of them the cells below a place that can have this type. A function value lends nothing that it has captured, so no place is behind one. A write adds its loans to all these cells and replaces none. If no place in or behind an input can have the requested type, that input contributes no destination. An opaque platform class can hold the requested type even when it declares no contents. A write through its loan still adds the loans of the written value. For example a function that always throws can declare a loan of a type that occurs nowhere in its input. A read gets the loans of all of them. If the region itself has the type and cannot contain another value of it, it is the place, and nothing is uncertain: `b.add(1).add(2)`.

Whether a place of type `P` can be meant by a loan of type `X` is answered by `program/types/placement`. The answer is yes if

- both are the same type,
- `P` or `X` is a union and one of its members fits: the place has the type of the union, the loan that of the member,
- `X` is a slice, and `P` is a list, an array or a slice with elements of the same type,
- `X` is a record type and `P` is a record or a class, because `has` shows fewer fields than there are,
- both are function types,
- `X` is an interface, a type parameter or its application. Any place can be behind these, so every cell counts,
- `P` is an interface, a type parameter or its application, because it can contain a place of any type.

If the place has a type without loans, nothing is looked for: nothing that is written there can bring one.

If one object has two places of the type, the call does not say which of them it was. A method that takes a function out of `this.all()` and puts it back is ORIGIN02 if the class has two such lists: the function could come from one and go into the other. An origin names a parameter and no field, so it cannot tell them apart. There are three ways around it:

- use the field itself, `this.first.pop()` and `this.first.add(…)`,
- give the list to a function once, `turn(this.all())`: inside of it there is one list,
- put the list and its methods into a class of its own. Then the call gives back that object, `this.first().turn()`.

A type that the rule does not know counts as yes. The step stays also if the function gives back the input itself. A part of a list, and the lock of a `Mutex`, are operations of the language that say which place they lend, so their entries have no such step.

### Where the search ends without a word

The rule for loans is only as good as the places where it finds nothing and says nothing. Each of them was read with one question: is the loan ruled out here, or was a case forgotten?

These stop the compiler, because nothing can be said:

| Place | When |
| --- | --- |
| `program/loans/positions`, the number of positions of a type | nobody has asked for the type before |
| `program/loans/positions`, the positions of a record | the record does not have the field |
| `verify/places/supply`, what an operation of the language gives | the operation is not known |
| `verify/releases/retention` and `verify/releases/handover`, a value that is kept or given | no operation has made the value |

These say nothing, and are right:

| Place | Why nothing is lost |
| --- | --- |
| fields of a `@reference` class, `Shared`, `Weak`, `Mutex`, a task, a sequence | what goes in is asked at each write whether its region stays |
| the key of a map | it is a text, a truth value or an integer (MAP01) |
| a constant of a module | the compiler works it out, so it refers to no local |
| the result of an `await`, and an item | the function that made it was asked when it returned or yielded it |
| a region that has several types | the region of the input is named itself |
| what the caller has put into a value of an open type, and an origin that does not hold for every type | the instance decides |
| a value with fewer loans than its place has positions | a call names only positions that its signature promises |
| `program/loans/flow` and `program/loans/scan` | they describe the form of a loan for a backend and decide nothing |

For what a place holds (section 2) it is the same question: is there a value that is moved, lost or released, and nobody notes it?

| Place | Answer |
| --- | --- |
| a move of a constant, of an element, from behind a loan, or of a part of an arm | stops the compiler. Typing refuses these moves (MOVE01), and `verify/checks/ownership` would have no state for them |
| a slot without a row is empty, a field without a row is full | a row is only left out if it says this. The end of a scope removes the rows |
| a write to a place without a state of its own | the old value is released as a part (`replacedPart`), the container stays as it is |
| an operation that is refused | the place counts as `Maybe`, so what follows is reported, and the body has a finding already |
| a result that nobody gets because a release has failed | it is kept in `abandoned` and released with the scope that is left next |
| a closure that can run again and lacks something at its end | ARROW02 (`keepCaptures`). A capture for which the arrow was refused has its finding there |

### Accesses

An operation reads or changes the place that it names. To **reach** a place is to follow its steps. At a `TargetStep` the walk continues at each entry of the cell. The result is a list of regions, each with the cells that were **used** on the way: these cells and the sets of their entries. Every cell on the way is accessed as well, in the same way as the place: `d.b = 5` through a loan in `d.b` is not possible while somebody reads `d`.

A `Pin` is a **shallow read** of the place, and then holds it.

- **The read.** The loans on the way are used, so they must be valid here, as for every access: a target may look for the place now. Then the pin ends each loan for change that refers to the place or to something around it, or to a cell on the way or something around that. The loans on the way are the exception, as for every access. The read is shallow: a loan for change of something deeper stays, and so does every loan for reading. This is so if the place is written with fields only. An index before it reads the count of the list, because `a[i]` does so ([part 17](17-arrays.md)), and that ends a loan for change of anything in the list:

  ```ts
  let p: mut<int32> = xs[0].n;   // xs: K[]
  xs[0].m = 7;
  p = 5;          // LOAN02: the index in the line before has read the count
  ```
- **The hold.** The pin makes an entry that is neither read nor changed but **held**. Its region is the place, and its set is as for a borrow. A change breaks it if it is of the place or of something around it, or of a loan on the way or something around that, however deep this loan lies. A change inside of the place does not. These are two questions: the depth of two places is compared only if they lie in the same storage. The `Unpin` reports each operation that has broken the pin itself, with the operation that made the pin as the related site: ACCESS03 at `s` for `s.red = reset(s)`. If the same operation has broken a loan on the way, the access of the place reports that one.

Ownership ignores both operations.

    s.p.n = f(s.p.m);    // accepted, the change is inside
    s.p = f(s.p);        // accepted, `s` is held
    s.p = f(s);          // ACCESS03 at the last `s`
    o.inner.list[grow(o.inner)]    // ACCESS03 at the last `o.inner`: it has the loan `list`

The hold finds the loans that are made after the pin. The read ends the older ones. A call that gets such a loan, or a value that contains it, does not say what it changes, so the hold alone cannot find it. It does not matter whether the loan is in an arrow, an object or an interface value. The next use of an ended loan is the finding, by the table under [Uses](#uses).

    let more = () => { xs = [8, 9]; return 1; };
    xs[more()]           // LOAN02 at `more`. The same if `more` calls `xs.add(3)` or changes only `xs[0]`, because it has lent `xs`.
    s.p.n = old()        // LOAN02 at `old`, if it replaces `s.p` or `s`
    h.list[more()]       // LOAN02 at `more`, if it replaces `h`, also if the list itself is not in `h`
    s.p.n = next()       // accepted, if `next` has lent only `s.p.m`

An ended loan stays ended, as after every access, also if the operand throws. So this is refused, although nothing holds `xs` in the handler:

    try { xs[parse(t)] = 1; } catch { more(); }    // LOAN02 at `more`

Both halves of a [split](17-arrays.md#9-split) have the depth of their whole. A loan of one half is no loan of the other half. For a pin of the whole it is a loan of the whole.

An access of a region breaks a loan if one of its entries `e` fits and the loan is not one of those that were used on the way:

- the regions overlap, and the access or `e` is more than reading; or
- the access is to a region that contains a cell in the set of `e`, and the access or `e` is more than reading. So a loan that was made through a view ends if the view is moved, replaced or lent for change.

| Operation | Access |
| --- | --- |
| `Copy`, `Test`, an operand | reads. A `Test` and an operand use all loans of the value, like a copy. In `n === change(n)` with objects, the comparison uses the loan of the left `n` (ACCESS03). |
| `Borrow` | reads. If it is a `Borrow` for change, the place counts as changed when the loan [begins](#a-loan-that-waits). |
| `Move`, `Write` | changes |
| `Pin` | reads the place, but nothing inside of it (see above) |
| the end of the scope of a slot | changes the slot, without a use. A temporary that is a loan itself is an exception: its end changes nothing. |

The exception is for a loan that lowering makes or that a call returns, and that the source does not name. In `const p: borrow<int32> = k ?? other;` a temporary holds the loan of `k`, and `p` is made through it. In `const p: borrow<P> = id(r).parsed` the temporary holds the loan of `r`. Nothing can refer to the temporary, and what `p` refers to goes on after it has ended. Two ends do break what was made through them, as in 0.2.0:

- a temporary with an owned value: with `new View(r).p` the view ends, and `p` with it;
- a loan with a name: `{ const q: borrow<F> = r; s = new View(q.parsed); }` leaves a view that is LOAN02 at its next use. A loan does not live longer than the name through which it was made.

Most slots have a type without loans, and nothing refers to them. An operation that reads or writes such a slot as a whole changes and breaks nothing here, so the rule does not look at it.

A borrow gives its result the regions it has reached, with the used cells. A copy or a move of a value gives each position of the result the fact of the same position of the source. A move empties the source. If a choice asks which arm a temporary holds, the temporary has no loans in an arm in which the remaining arms of the union have none: in `maybe(log) ?? new M(log)` the right side runs only if the first value is null, so its release reads no loan and `log` is free. `Rule.enter(facts, choice, taken)` starts an arm. A named slot keeps its loans until it is written or moved, as in 0.2.0. A `Widen`, an array, a closure and an interface value put all loans of their inputs into one cell.

A loan also knows which arms its place has: the arm, if the place ends in an `ArmStep`, or else the `view` of its `Borrow`, if that has fewer arms than the stored type. The place cannot change while the loan can be used, so the view stays true as long as it matters. If an arm is reached through such loans, or lent with a view of its own, a place whose view has none of these arms is left out: it holds nothing there that could be lent. The new loan then needs no loan on the way to it, because the new loan has an entry of its own for everything it can refer to. So a change of the place that was left out does not concern it. A change beside its own place does not either, although that breaks the loan of the whole union.

    if (x === null) pair((flag ? x : other) ?? 0, x);     // the first input refers to `other` or to 0, and `x` can change
    if (x === null) whole(flag ? x : other, x);           // ACCESS03, the first input can refer to the whole union

A loan of a whole union for change has no view, because the place can get another arm through it. A loan of one arm cannot replace the arm. Where two paths bring different views of one place, the entry has none. A result of a call has none either: it can refer to something inside of the place.

### A loan that waits

A `Borrow` for change into a temporary **waits**, until an operation takes the loan or changes something through it. While it waits, it counts as a loan for reading: others can read the place and everything in it, and the entry of the loan breaks if something changes the place, moves it, or lends it for change and that loan begins. A read through the waiting loan is checked like every use and leaves it waiting.

    c.set(c.x + 1);          // accepted: `c` is lent, read, and the call takes the loan
    x += x;                  // accepted: the `Write` changes through the loan
    c.set(change(c.x));      // ACCESS03 at the last `c.x`: its loan has begun before
    set(x, x);               // ACCESS03 at the last `x`, if the second input is a loan of `x` and no copy

- The loan **begins** at the operation that takes the temporary, such as a `Call`, or that writes through it. The beginning is a change of the place through the path of the loan. It breaks every other loan of it, with the exceptions that every access has for the loans that it goes through.
- An operation checks all loans that it takes together. They begin in the order of the inputs, and after each one the others must still be usable. So two inputs for overlapping places are refused, in both orders, and a loan inside of an arrow or an object is found as well. The finding is ACCESS03 at the later one of the two, with the earlier one as the related site, or LOAN02 if the refused input goes through a loan with a name.
- A loan that was made before the `Borrow` counts as broken by it, so a later use has the same finding as if the loan had begun there. One that was made after it counts as broken by the operation.
- If a later input fails, the loan ends without having begun.
- **What is known about the place ends when the loan begins.** Only from there on can the other side store another value. So everything that a loan for change ends beside other loans, which members are left and what the value owes, it ends at its beginning, before each edge out of that operation. For a loan that waits this is the operation above, and for every other one its `Borrow`. While a loan waits, all of this stays as it was, also where a later input fails, and a test in a later input narrows like every test.

      let x: Tx | null = null;
      put(x, fail());                      // accepted: nothing was stored when `fail` ends
      put(x, x === null ? 0 : other());    // FINISH02 at the end: `put` can store a `Tx` after the test

  `core/bodies/fillers` knows which loan waits in a temporary, and says for an operation which places are lent by the loans that begin there. `verify/checks/loans`, `verify/checks/ownership`, `verify/places/conditions` and `instances/members` ask it. Typing ends its facts after it has typed all inputs of the call, which is the same moment.
- A loan that is stored, captured, given back, moved on or chosen has been taken, and does not go on waiting. A loan that comes from something else than a `Borrow`, such as the result of a call, does not wait either, and a temporary that several operations fill does not wait: a target has it as a value and cannot make it later.
- A suspension breaks a waiting loan like every other one ([part 9](09-concurrency.md#5-what-lives-across-a-suspension)).

### Uses

A loan is used by an access through it, by a `Borrow` of its place, by a copy or move of a value that contains it, by an operation that takes over the slot, and by a release that runs a hook which can reach it (`LoanPosition.cleanup`). A use needs that

- the loan is not broken,
- no loan on the way that it needs is broken, and
- no loan inside the regions that it refers to is broken. A `mut<View>` is only usable as long as the view is.

If this fails, one loan is the **cause**: the nearest one, from the used loan outwards and then inwards, with a break that does not come from a loan through which it was made itself.

| The cause is in | Finding |
| --- | --- |
| a named slot | LOAN02 with the declaration of this slot. The position is the use. If a temporary is used, it is the operation that filled it. For a write through the loan it is the whole assignment, `p.n = 8`. A compound assignment reads first, so in `p.n += 8` it is the place `p.n`. After a suspension (SUSPEND03) it is always the place. |
| a temporary | ACCESS03 at each operation that broke it, with the operation that filled the used slot |

A temporary was filled after a use of everything it depends on. So for its use only the breaks between these two operations count. The others have a finding already. If the arms of a choice have put different loans into the used slot, the related site is the arm whose loan is broken: `x` for `two(b ? x : y, x)`. An arm that is a choice again passes on the site of its own arm, and `x ?? y` counts as a choice. After ACCESS03 the breaks are removed, so it comes once. Several uses of a named loan give several findings, as in 0.2.0. A refused operation gives its result no loans, and a refused write leaves its place as it is.

    two(x, x)                    // ACCESS03 for two inputs that are lent, one of them for change
    see(mk(x).v) + x             // allowed: nothing uses the temporary view after `x` is read
    g(q.n, p.n)                  // q is mut<P> = p: LOAN02 at `q.n`, with the declaration of q

**The end of a scope.** Slots end in the order of release: temporaries, then names, the last one first. The hook of an owner is a use after everything before it in this order has ended. So the rule marks for each edge which slots have ended on it already. A cleanup that needs one of them, or a broken loan, is LOAN02 at the edge, or at the closing brace. A function value or an interface value does not say by its type what its release uses. `ClosureBuild` and `InterfaceBuild` mark the entries of its loans (`cleans`) if a captured or contained value has such a hook, and then the release uses every loan of the value. It comes once for each owner. This finds more than 0.2.0:

    let g: H; let r = new R(1); g = new H(r);    // LOAN02: r ends first, and the hook of g reads it

### Writes

A write into a loan field that already has a loan goes through it, so it is no write to the cell. Only the first store in a constructor and the initialization of a name install a loan into a cell. A write of a value installs all loans of the value.

First the place is accessed, which breaks the loans that depend on the old value. If the old value has a hook, its loans are used. Then each entry of the value is checked:

| The written place is | An entry is allowed if | Otherwise |
| --- | --- | --- |
| the result, or a part of it, also if a constructor fills it through a loan as in `this.items.add(item)` | its region is inside one that the declared origins of this position name, or behind a loan inside of it | ORIGIN02 |
| behind an input | its region is inside what the caller has put into this cell, and it was made only through inputs and through the loans used to reach the place. Or an input has brought the loan, and the declared type of this input does not show it: then the function keeps this input ([closures](06-closures.md), section 8) | ORIGIN02 |
| in lasting storage: the way to the place, through all its steps, arms and loans, leads through a `@reference` object, a `Shared` or the guard of a `Mutex` | an input has brought the loan, and the function then keeps this input ([closures](06-closures.md), section 8) | ORIGIN02 |
| anything else | its region is not inside the place itself, and if the place is reached without a loan, it was not made through a cell of the place | ORIGIN02 |

Whether a region is in lasting storage is kept with the region when it is made. It has the answer of the region around it, or it is yes because of the type that has the step. So the answer cannot get lost where a union has another type than its arm, or where a loan begins inside of the object. A place *somewhere inside* is in lasting storage if a place of its type can be in such storage there.

If a write reaches several places, the rule holds for each of them.

A called function that stores a value is checked twice, each time by what is known there. In `function put(i: mut<In>, k: owned<() => int32>): void { i.f = move(k); }` nobody can see in the type of `k` whether it holds a loan. So the body is right, and the function keeps `k`. A caller that gives it a function with the loan of a local gets ORIGIN02 at the argument. In `function put(i: mut<In>, v: owned<View>): void { i.v = move(v); }` the type of `v` shows the loan, and every caller would be refused. So this is ORIGIN02 at the store.

An explicit transfer has a call and an operand. A rejected read refers to the operand. ORIGIN02 is at the operation that filled the value (the whole call for an explicit move or copy), with the declaration of the root of the entry. If the loan was made through the destination itself, as in `v = new V(v.n)`, it is the declaration of the destination. A local that ends too early needs no check here: its end breaks the loan.

Then the cells of the place get the new facts. If the walk has reached exactly one region, without an unknown element, and nothing stands for more than it, the facts are replaced. Otherwise the entries are added. The used cells and those inside the place are removed from the sets of the new entries: the old value is gone.

    function put(e: mut<Editor>): void { let b = 2; e = new Editor(b); }    // ORIGIN02
    let e = new Editor(a); { let b = 2; e = new Editor(b); } e.value = 3;   // LOAN02 at the last statement

### Calls

A call uses every slot that it takes over. `Evidence` gives the promises of the target: which loan position of the result depends on which input, either on the storage of the input or on a loan position of its type. Then

- for the storage of an input that is a loan, the result gets the entries of this loan,
- for a position of an owned input, it gets the fact of this position,
- for a position behind an input that is a loan, it gets the entries of the cell there, with this cell and the set of the loan added.

The position of a result that is a loan itself is 0. An origin that is not certain in an open type gives nothing (section 5, open types).

If the promise only allows reading, the entries only read. The body of the called function is never looked at. An input that is lent for change keeps its facts, because the called function brings no new loan into it: it can put back what the caller had put there, or something that depends on nothing, or an input that it [keeps](06-closures.md) and that was checked at this call. `replace` has a rule of its own.

### Copies for inputs

[Ownership](../OWNERSHIP.md#inputs-that-are-copied) says which reading inputs get a copy. `typing/places/transfers` decides it at the completed call, from the type of the input after the type arguments are put in (`supportsCopy`) and from the origins of the result. Lowering makes a `Copy` into a temporary and lends the temporary, as it does for a computed argument. So the input is a loan for reading for every function, function type and method of an interface, whoever made the copy. No signature, claim, overload or type of a function says anything about it. An instance has the `Copy` that its template has.

`Facts.spare` comes from the walk over the loans. The temporary gets an entry as if it held a loan of the place. A change, move or suspension that breaks this entry before the call has ended gives no finding, and the copy is needed. If nothing breaks it, the copy is spare. In a loop a copy that one round needs is needed. `verify/places/spares` asks `Fillers.inputCopy` for these copies: the input of a `Call` is a loan of a whole temporary without a name whose only value is a `Copy`, or a `Widen` of one. A copy that contains loans, the result of a choice and a written `copy(p)` are never spare.

An async function whose input has a declared type that is copied implicitly copies it into a slot of its own before its body begins. All uses in the body mean this slot, so the rules for [suspensions](09-concurrency.md#5-what-lives-across-a-suspension) see an ordinary value. A copy that contains a loan keeps the loan and does not live across a suspension.

### Replacing the receiver

A hook or a finish method cannot replace its whole receiver, also not through a function that it calls. A **share** is what a caller has lent for change with one input: what the loan itself refers to, what the loan at one loan position of an owned input refers to, or anything behind those. The last ones are one share for each input.

While a body is walked, `verify/releases/handover` records

- each write of a whole share,
- each call that gets a whole share of this body, with the share that it is for the called function, and
- the same two for the receiver of a hook (what `this` refers to) or of a finish method (the slot of `this`).

A capture of a closure is an input of its body. A function value and an interface method can do everything with what they get. For an external function and an operation of the language `Evidence.replaces(target, input)` says it. `verify/places/demands` starts at the shares that are written and goes back over the calls after the last body. If it comes to a receiver, the finding is DROP03 or FINISH03 at the write or at the input of the call, with the declaration of the method.

    @drop end(this: mut<R>): void { reset(this); }      // DROP03 at `this`
    function reset(r: mut<R>): void { r = new R(); }

**Suspension** needs to know which places live across it. [Part 9](09-concurrency.md#5-what-lives-across-a-suspension) finds them while it goes forward, at the use.

## 6. Tests

- Each row of the tables above, and each code with its position and related position from 0.2.0.
- Random bodies against a second implementation that follows every path: it executes the body with all choices up to a bound, with real owners and real loans. Every owner is released exactly once on each path, in the order that the text of the language gives. A finding exists exactly if some path reads an empty place, leaves a hole or uses a broken loan.
- The release order against the same reference with up to four fields and all orders of arrival, including the cycle of section 3 and a field that is written again.
- Nested loops with and without the changes of the previous visit give the same facts, findings and lists: a changed entry with a key that the previous visit did not have, an object with a hole on one path only, an inner loop that is not reached in one round, a loop in a finalizer (part 8). The number of walks for 20 nested loops.
- Loans against a reference that keeps for each path which loan was made from which, in random bodies with views, reborrows, moves, replacements and loops. A loan is dead there as soon as an access that is not through it touches what it depends on.
- A view that comes from two loans on two paths, a provider that is replaced while its view is used later, a loan installed through a view, and two loans in one object.
- Two missing fields at one return give two findings, also after a loop. A field that a finalizer writes after the return is not missing.
- Classes with one field in all of these: moved as a whole and by its field, on one path or on both, refilled, and written as a whole over a hole.
- Deliberate breaks of the join, the order, the flags, the overlap and the proof of section 4.

## 7. Places and transfers in a checked body

| File | Owns | Excludes |
| --- | --- | --- |
| typing/places/places | Source places, roots, projections and the rights of the last step | Which fields have values |
| typing/collections/members | Field and method selection from a class and its published header | Instance numbering |
| typing/places/missing | FIELD04: the name, the type of the value, and what to write if a list, a present value or one member of the union has it | Looking for the member |
| typing/places/transfers | Selection of a move, a copy or a loan for a given use | Conflicts between two uses |
| typing/inputs/construction | Constructor selection, receiver and result context | Field initialization on a path |
| typing/places/installation | First stores to direct readonly fields and loan fields across branches and loops | Values of other fields, conflicts |
| lowering/places/places | One evaluation of a root, field positions and steps through a loan | Access checks |
| lowering/places/transfers | Preparation of inputs, loans, moves and copies from the selected use | Selection of a grant |
| lowering/frame/construction | Start and completion of the result object | Whether completion is legal |
| program/loans/positions | Whether a closed type holds a loan, its numbered loan positions, field positions and hooks that can reach a loan | Active loans at a point |
| program/types/placement | Whether a value of one type can have a place in it that a loan of another type refers to, also in lasting storage | Regions and loans |
| program/loans/promises | Signature origins projected to numbered input and result positions for each instance | Body analysis |
| program/types/layouts | Reachable layouts, fields, hooks and cleanup parts in the program | Physical representation |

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
| Written `replace(p, v)` | Check `p` as for an input `mut<T>` and `v` as for `owned<T>`, and call `replace value` |
| Fresh owned value | Hand over its temporary once |
| Read input whose type is copied implicitly, if no origin of the result names it | Copy the place when the argument has its turn, and lend the copy. Pass a constant directly or lend the temporary of a computed value |
| Other read input | Lend the place for reading, pass a constant directly or lend the temporary of a computed value |
| Mutable input | Lend a writable place for change |
| Result by loan | Install the selected loan in the result slot and check its support before return |

The value of an arithmetic operand is captured before later operands run. In `x + update(x)`, where `update` changes its argument, the addition uses the original value of `x`. For `pair(x, x)` with a second parameter of type `mut<int32>`, a first parameter of type `int32` or `owned<int32>` gets an independent copy. If the result names the first parameter, or if its type is not copied implicitly, it borrows `x` and the second argument conflicts with it. The signature and the type decide this alone. A copy is never made because loans conflict.

## 8. From places to operations

A prepared place has a root and a run of steps in the body pool. Evaluate a computed root once. Map fields to `FieldStep(position, type)`. Follow a stored loan with a `TargetStep(type)` exactly when the source use goes through it. A read or transfer uses the origin of that use. A `Borrow` into a named loan uses the declaration as the related site for later diagnostics.

- A simple assignment prepares its destination, evaluates the value, then writes it. It does not lend the destination for the duration of the value. It [pins](00-core-and-program.md) what is around the last field or element.
- A compound assignment borrows the destination for change in the scope of the full expression. Read the old value once through that temporary, as the selected operator takes its first input: a copy for a number or a text, a loan for an operator of a class that borrows. Evaluate the right side, compute and write through the same temporary. Only paths through the temporary use the loan. No operation takes it, so it [waits](#a-loan-that-waits) until the write. The loan ends on leaving the scope. `x += x` is accepted. `x += change(x)` is not, although `x = x + change(x)` is, because a simple assignment does not hold the whole destination.
- `replace(p, v)` borrows the place for change into a temporary, evaluates the value, and then calls the built-in operation `replace value` with both. The loan [waits](#a-loan-that-waits) until this call, as every loan for change that is an input. For verify the call is one step with a row of its own: exactly the loans of the old value go to the result, and exactly those of the new one into the place, by the rules of a `Write`. Nothing is released, and no hook runs. What the result owes is what the declared type says, or what `view` says if that is less. An ignored result is released, or refused if it has to be finished, as for every call.
- For a method, evaluate the receiver before the written arguments. An input for change is lent at its turn, also if later ones read the place: the loan waits for the call. It is input zero of the core signature, slots and call. A static method has no receiver. Named inputs belong to the root scope in signature order. A terminal receiver is owned.
- A full expression with temporary owners or temporary loans has a scope. Install the result in its destination before leaving. For a return, write the result then leave through the return edge. The scope and the root use that same edge.

### Construction

The grammar rejects field initializers in a class declaration (SYN03). A class with fields must have a constructor (FIELD01). An explicit constructor is a callable returning an owned instance of its class. It takes its written parameters. The caller uses an ordinary direct call. Of [several](../GENERICS.md#several-constructors) each is a declaration with a header, a body and instances of its own, so typing, lowering and verify see one at a time. `signatures/inputs/origins` reads the names on the fields once for each of them. Inside the constructor the result slot is the root of `this`. Start with `Begin(result, type)`. For `this.f = value` the destination is the result with the field step for `f`. While installing a loan field stop at that cell. Each return names this slot, and a normal one is only the `Leave`: a finalizer can still write fields. An implicit return uses the closing brace. A fieldless default construction needs only `Begin` and `Complete` on its temporary at the use. No invented declaration enters the instance queue.

The last field can arrive long before the return. The verifier decides when the object has a whole-object release. A failing edge out of construction never transfers the result to the caller.

### Publication and evidence

For each reachable class publish one layout by closed type. Use the declared order, field names, types and content modes. Reserve a drop hook in the same queue as other calls. A cleanup contains the hook and the owned parts in release order. A finish obligation stays distinct from a release. A borrowed field does not own its referent. The layout description used by verification and the one published to the backend share the same field decisions. Private checking can read the same declarations without adding layouts or hooks to the public program.

### Single-use request roots

A reusable closure must leave each capture ready for the next invocation. Ask the body evidence whether this is the single-use root of an explicit compile-time request. That root has no later invocation. Its free places still participate in the ordinary grant and move checks within the operand. Every arrow created inside it remains a reusable closure.

## 9. Source and target checks

Use the public project entry and real emitted modules for construction, reads and writes through methods, direct and nested projections, copied and moved arguments and returned loans. Check the source positions of access errors, a moved only field, a move repaired on both branches, a failed operation with an open hole, a temporary passed to a read input, a field backed by a shorter-lived local and a replacement through a returned view. Compare release order and counts on early returns, normal exit and failure. Retain the independent checks of section 6.
