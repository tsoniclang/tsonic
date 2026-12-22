# 3. Classes, ownership and borrows

[Design index](README.md) · [Core and Program](00-core-and-program.md) · [Functions and scalar values](02-functions.md)

A project with classes can run: construction, fields, methods, moves, copies, borrows, results with origins, and cleanup with `@drop` and `@finish`. This file describes the verify part. Typing and lowering of classes are added before that work starts.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| verify/paths (not written yet) | The places of a body as a tree: slot, field, element, referent. Whether two of them overlap | State |
| verify/ownership (not written yet) | What each slot and field holds, and LOCAL01, MOVE02, FIELD01, FIELD03, FIELD05. Replaces `verify/initialization` | Loans |
| verify/arrival (not written yet) | The order in which the fields of an unfinished object were filled | Named owners |
| verify/release (not written yet) | The release steps of one edge, and FINISH02 | When an edge exists |
| verify/flags (not written yet) | The edges that set and clear a flag | Who needs a flag |
| verify/access (not written yet) | Which places an operation reads, changes, lends or takes | Conflicts |
| verify/loans (not written yet) | What each loan depends on, and ACCESS03 and LOAN02 | What a signature promises |
| verify/origins (not written yet) | What a result may depend on, and ORIGIN02 | Inference of origins in a signature |

`verify/exits` gets the lists of `verify/release` instead of empty ones. Equal lists become the same run.

**Who decides what.** Typing decides what follows from declarations: MOVE01 (the place is not owned here, `const`, `readonly`), ACCESS01, ACCESS02, FIELD02, FIELD04, FIELD06, LOAN01, DROP02, FINISH03. Verify decides what depends on the path: the codes in the table above, and DROP03 with the effects of part 8. A body with a finding of typing does not reach verify.

## 2. What a place holds

The state of a slot or a field is one of three values. A missing fact is `Empty`.

| State | Meaning | Read, move, borrow |
| --- | --- | --- |
| `Empty` | no value on any path | finding |
| `Full` | a value on every path | allowed |
| `Maybe` | a value on some paths | finding |

Where paths meet, equal states stay and different ones become `Maybe`. This replaces the state `Ready` of part 2: a slot was ready if it is `Full`.

- `Move` of a slot makes it `Empty`. A later read is LOCAL01 at the read, with the declaration of the slot.
- `Move` of a field makes a hole. The fields of a complete object have no facts. The first hole in an object opens it: from there its fields have facts, `Full` except for the hole. When all are `Full` again it is closed and the facts are gone.
- A read, move or borrow of a place needs the place itself, everything it is inside of, and everything inside it. A missing part is MOVE02 with the declaration of the field. Siblings of a hole can be used.
- An edge that releases an object with a hole is MOVE02 at the operation of the edge. This includes the `failed` edges: a hole has to be filled before something can fail.
- A value of an implicitly copyable type can be moved as well. It becomes `Empty` like any other, and it has no release.

**Construction.** `Begin` opens an object whose fields are all `Empty`. A write to an empty field is a first store. `Complete` needs all fields `Full`: otherwise FIELD01 at the operation, for each field, with its declaration. A read of a field that is not `Full` is FIELD05. A use of the whole object before `Complete` is FIELD03.

The object is one owner from the moment the last field is filled, not from `Complete` on. If a check after that fails, the hook of the class runs. So the release of an open object depends on what is `Full`:

| Fields | Release |
| --- | --- |
| all `Full` | the object: hook, then fields in reverse order of declaration |
| some `Empty` | the full fields in reverse order of arrival. No hook. |
| some `Maybe`, and all could be there | `Either` with the flag of one of these fields; each side is decided again |

**Terminal methods.** The body of a `@finish` method opens its receiver at the start with all fields `Full`. Its fields are released one by one, the hook never runs, and an empty field at the end is not a hole.

## 3. Releases

A slot has a release if its type is not implicitly copyable and it is not a loan. The order inside a scope:

1. Named owners in reverse order of declaration. A write or a move does not change this order. It is the order of the slots in the body.
2. A temporary belongs to the scope of its full expression. Temporaries are released in reverse order of acquisition. This is the order of the last operation that fills each, in the order of the walk. A temporary that both arms of a choice fill comes after the ones inside the arms.
3. Only the fields of an open object can arrive in an order that depends on the path. See below.

The result slot has no release on a `ReturnExit`: the caller owns it. Inputs that are owned belong to the root scope and are declared before all locals.

| State at the edge | Step |
| --- | --- |
| `Full` | `Release` with `always` |
| `Maybe` | `Release` with `ByFlag` |
| `Empty` | none |

A type that must be finished has no release. If such a slot is `Full` or `Maybe` on an edge out of its scope, or before a write, this is FINISH02 at the operation of the edge, with the declaration of the slot. Part 4 adds the arms of a union: an arm that is known to be empty owes nothing, and `ByArm` can replace a flag.

**Before a write.** `Write.previous` is the release of what the place holds: always, by flag, or nothing. The value is ready before; then the old one is released, then the new one is stored. If the state is `Maybe`, the write is a first store on some paths.

**Flags.** A place gets a flag only if some edge or some write asks for it. `set` lists the `completed` edges of all operations that fill the place, `clear` those that empty it. A flag is clear whenever control enters the scope of its slot. So `Flag` gets the field `scope`, and a backend clears the flag there. Without this an owner of the previous round of a loop would be released again:

    while (more()) { let r: R; if (test()) r = new R(); }

**Order of arrival.** For an open object the fact is a row `Arrival { fields, conflicts }`: the fields that have arrived on some path, in an order that fits all paths, and the pairs for which two paths disagree. A join merges the orders and collects new pairs. Fields and pairs are only added, so a loop comes to an end. A pair has a flag: set by the operations that fill the second field, cleared by those that fill the first. A write of a field that is already there is no arrival; the field keeps its place in the order, as in 0.2.0. If the field is there on some paths only, the change of the flag of the pair depends on the flag of the field: `unless`. Fields without a conflict are released in order; a pair with one becomes `Either(flag, …)`. More than two fields in conflict give nested ones. Each step that is made charges a unit of work.

    if (test) { this.a = first(); this.b = second(); }
    else      { this.b = second(); this.a = first(); }
    check();            // fails: b then a, or a then b

    if (test) this.a = first();
    this.b = second();
    this.a = third();   // an arrival only if test was false
    check();            // fails: b then a if test was true, else a then b

## 4. Loops

The state can now get worse in a loop: a move in the body makes a slot `Maybe` at its start. The walk repeats the body until a round changes nothing. Every state has a finite number of steps that it can take, in one direction, so this ends.

- A finding of an early round is also one of the last round. It is reported once for each operation and code.
- Lists of releases, flags and arrivals are recorded in each round again, and the last round decides.
- On the way out of a scope its slots become `Empty` again. In part 2 this was not necessary, because an empty slot joined with a full one was not ready in any case. Here it would give `Maybe` and a flag that nothing needs. `Rule` gets `forget(facts, scope)`, called where control goes on outside the scope.

**Loops in loops.** Each round of an outer loop walks the inner loop again. If the inner loop began from its entry each time, `n` loops that each need two rounds would take `2^n` walks. It begins instead from `start = join(entry, last)`, where `last` is the state at the start of its body after its previous visit.

This gives the same result. Let `F` be the effect of the body on the state at its start, and `E1`, `E2` the entries of two visits. The walk computes `lfp(E) = ` the least state `S` with `S = join(E, F(S))`.

1. `F` is monotone: every transfer and every join is.
2. `E1 ≤ E2`: the second visit comes from a later round of the outer loop, whose state only got worse. No finalizer lies between, because a finalizer is walked for each continuation by itself and then has no previous visit.
3. So `last = lfp(E1) ≤ lfp(E2)`, and `E2 ≤ start ≤ lfp(E2)`.
4. Repeating `join(start, F(...))` from a state between `E2` and `lfp(E2)` ends in `lfp(E2)`.

A key that only one of `E2` and `last` has is joined with `Empty` for the other, as at any join. Keys of slots inside the loop are `Empty` in both. A loop that is not a round of an enclosing one starts without `last`.

`Paths` in `flow` gets `seed(facts, previous, rule)`, which joins the keys of `previous` with the current facts. Narrowing in typing does not use it, because a selection there can change with the state.

## 5. Loans

A **loan** is a slot that holds a borrow, or a value with borrows inside. Its fact is a row `Support { places, broken }`.

- `places` are what the loan depends on, each with the way it is used: read or changed. For a borrow of `x.f` this is `x.f`. For a borrow through another loan `p` it is the place behind `p`, and everything that `p` depends on, narrowed to the same part.
- `broken` is the first operation that conflicts with it, or null.

Each operation has a list of accesses: a place and one of `read`, `change`, `lend for reading`, `lend for change`, `take`. A `Move`, a release and the end of a slot's scope take. An access conflicts with a loan if the places overlap, one of the two is more than reading, and the access does not go through the loan itself or one of its children.

| The loan is in | On a conflict |
| --- | --- |
| a temporary that has not been taken | ACCESS03 at the access, with the place where the loan was made. The call that takes the temporary always uses it. |
| a named slot | the loan becomes broken. The next use is LOAN02 at the use, with the declaration of the slot. Without a next use there is no finding. |

So no analysis of later uses is necessary. A use of a loan is a read, a write or a borrow through it, a move or copy of a value that contains it, and a release whose cleanup can reach the borrow. Several uses give several findings, as in 0.2.0.

Where paths meet, the places of both are joined, and a loan is broken if it is on one path. The set of places of a body is finite, so this ends as well.

**Overlap.** Two places overlap if one is a prefix of the other. Different fields of one object do not. Elements of a fixed array do not if both indices are constants and different; an index in a slot can be any element. A place behind a loan overlaps with the places the loan depends on.

**Calls.** The result of a call that is a loan or contains loans depends on the inputs that the signature names as origins: on everything those inputs depend on. `Effects` therefore also answers `signature(target)`. The body of the called function is never looked at.

**Results.** Before a `ReturnExit`, each place in the support of the result slot must be behind an input that the declared origin names. Anything else is ORIGIN02 at the operation that wrote the result: a local, a temporary, an owned input, or an input that is not named.

**Suspension** needs to know which places live across it. This is the first question about later uses, so `verify/backward` and `verify/liveness` come with part 9.

## 6. Tests

- Each row of the tables above, and each code with its position and related position from 0.2.0.
- Random bodies against a second implementation that follows every path: it executes the body with all choices up to a bound, with real owners and real loans. Every owner is released exactly once on each path, in the order that the text of the language gives. A finding exists exactly if some path reads an empty place, leaves a hole or uses a broken loan.
- Nested loops with and without `seed` give the same facts; a changed entry with a key that the previous visit did not have; the number of walks for 20 nested loops.
- Deliberate breaks of the join, the order, the flags, the overlap and the proof of section 4.

## 7. Open questions

None in the verify part.
