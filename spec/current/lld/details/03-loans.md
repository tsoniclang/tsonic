# [3. Classes, ownership and borrows](../03-ownership.md)

## 5. Loans

Loans have a walk of their own, after the one for ownership: the rule `Loans` with `Forward`, `Facts` and `Merge` as in section 4. The two rules ask each other nothing. A slot is **quiet** if its value has no loans and it is an owner, or an input or a capture that is lent for reading. Nothing in the body can break the loan of such an input, because a change through it is impossible and a change through another input does not touch it. Only a suspension breaks it, so in a task and in a sequence no loan is quiet. A body in which every slot is quiet skips the second walk. The body of a `@finish` method never does. A body with findings of the first walk gets the second one as well, and both report.

In a body with other slots the walk skips an operation if it can complete, it transfers, computes or builds a value and every slot that it reads or fills is quiet and never the root of a `Borrow` or a `Pin`. No loan refers to such a slot, so the operation can neither use nor break one. The walk still charges one unit for its visit. If the body has a protected region or an owner whose release uses loans, an operation that can fail is not skipped, because its error needs the state of the loans.

### What is stored

A **region** is a place as a path from a root: `flow/regions` has a tree of them. A root is a slot. The steps are a field, a field that several members of a union have, an element with a known index, an element with an unknown index, `inside`, which is any place in a region or behind it (see below), and `target`, which is what a loan refers to if the caller has provided it. An `ArmStep` is no step: a union and its active arm are the same region. Two regions **overlap** if no step on the common part of their paths is proved different. Different fields and different known indices are. So are two shared fields with different names. A shared field and a field below the same union are different if no row of the shared step has the member of this field with its position. A row with an open position stands for every field of its member. A field below a union belongs to one member, so the fields of two members at one position are different too.

A type has **loan positions**: the borrows in it, each with its path of fields, as `types/relations/origin-projection` lists them. A function value and an interface value have one position, because they can hold loans. Everything below a list, an array, a map or a union shares one position. The formed type decides this for inputs, results and fields. If a union has only one member after normalization, use the positions of that member, including its field names in an explicit origin map. For example, the loan of `Mark.log` is still at `log` in `Mark | never` and `Mark | Mark`. A **cell** is a region that holds a loan: a slot or a field with a loan as its content, or an array or a union that has loans inside. Cells are the keys of the walk.

`program/loans/positions` lists the positions of each closed type once. Most types have none, and that is decided first: a type holds a loan if it is a function or an interface value, if a path of its layout ends at a loan, or if the actual type at the end of another path, an arm or an element holds one. Which paths end at a loan and which at a type parameter, says the layout of the class ([part 1](../01-source-to-signatures.md)). The answer is kept for each type on the way, so each type looks at its own paths once, and `n` types that contain each other, like `Box<Box<Box<int32>>>`, cost `n` steps and not `n²`. A type can contain itself by way of an array without elements, as `Tree<F>` with a field `F<Tree<F>>` does for `type None<T> = T[0]`. The types of such a cycle reach each other, so they get their answer together, from the first of them that was begun. Every other way back to a type ends before: a `@reference` class has no paths, because its storage keeps no loan, and a class that contains itself by value is SIG06. Only a type that holds a loan is expanded into positions. That costs the length of all its paths, which is the size of the answer.

The fact of a cell is a `Support { entries, breaks }`.

- An **entry** is one thing that the loan depends on: a region, whether it is read or changed, and the **way**: the set of cells through which the loan was made. For a borrow of `x.f` the region is `x.f` and the set is empty. For a borrow of `p.f` through a loan `p`, each entry of `p` gives one entry: its region with the step `f`, and its set with `p`. It also says whether the release of the closure that holds the loan uses it ([closures](../06-closures.md), section 9).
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

This is the answer for a class in place of `T`. `test/escapes/open/types.mjs` compares the two, and an instance with this class ([part 12](../12-cases.md)).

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

- **The read.** The loans on the way are used, so they must be valid here, as for every access: a target may look for the place now. Then the pin ends each loan for change that refers to the place or to something around it, or to a cell on the way or something around that. The loans on the way are the exception, as for every access. The read is shallow: a loan for change of something deeper stays, and so does every loan for reading. This is so if the place is written with fields only. An index before it reads the count of the list, because `a[i]` does so ([part 17](../17-arrays.md)), and that ends a loan for change of anything in the list:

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

Both halves of a [split](../17-arrays.md#9-split) have the depth of their whole. A loan of one half is no loan of the other half. For a pin of the whole it is a loan of the whole.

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
- A suspension breaks a waiting loan like every other one ([part 9](../09-concurrency.md#5-what-lives-across-a-suspension)).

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
| behind an input | its region is inside what the caller has put into this cell, and it was made only through inputs and through the loans used to reach the place. Or an input has brought the loan, and the declared type of this input does not show it: then the function keeps this input ([closures](../06-closures.md), section 8) | ORIGIN02 |
| in lasting storage: the way to the place, through all its steps, arms and loans, leads through a `@reference` object, a `Shared` or the guard of a `Mutex` | an input has brought the loan, and the function then keeps this input ([closures](../06-closures.md), section 8) | ORIGIN02 |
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

If the promise only allows reading, the entries only read. The body of the called function is never looked at. An input that is lent for change keeps its facts, because the called function brings no new loan into it: it can put back what the caller had put there, or something that depends on nothing, or an input that it [keeps](../06-closures.md) and that was checked at this call. `replace` has a rule of its own.

### Copies for inputs

[Ownership](../../OWNERSHIP.md#inputs-that-are-copied) says which reading inputs get a copy. `typing/places/transfers` decides it at the completed call, from the type of the input after the type arguments are put in (`supportsCopy`) and from the origins of the result. Lowering makes a `Copy` into a temporary and lends the temporary, as it does for a computed argument. So the input is a loan for reading for every function, function type and method of an interface, whoever made the copy. No signature, claim, overload or type of a function says anything about it. An instance has the `Copy` that its template has.

`Facts.spare` comes from the walk over the loans. The temporary gets an entry as if it held a loan of the place. A change, move or suspension that breaks this entry before the call has ended gives no finding, and the copy is needed. If nothing breaks it, the copy is spare. In a loop a copy that one round needs is needed. `verify/places/spares` asks `Fillers.inputCopy` for these copies: the input of a `Call` is a loan of a whole temporary without a name whose only value is a `Copy`, or a `Widen` of one. A copy that contains loans, the result of a choice and a written `copy(p)` are never spare.

An async function whose input has a declared type that is copied implicitly copies it into a slot of its own before its body begins. All uses in the body mean this slot, so the rules for [suspensions](../09-concurrency.md#5-what-lives-across-a-suspension) see an ordinary value. A copy that contains a loan keeps the loan and does not live across a suspension.

### Replacing the receiver

A hook or a finish method cannot replace its whole receiver, also not through a function that it calls. A **share** is what a caller has lent for change with one input: what the loan itself refers to, what the loan at one loan position of an owned input refers to, or anything behind those. The last ones are one share for each input.

While a body is walked, `verify/releases/handover` records

- each write of a whole share,
- each call that gets a whole share of this body, with the share that it is for the called function, and
- the same two for the receiver of a hook (what `this` refers to) or of a finish method (the slot of `this`).

A capture of a closure is an input of its body. A function value and an interface method can do everything with what they get. For an external function and an operation of the language `Evidence.replaces(target, input)` says it. `verify/places/demands` starts at the shares that are written and goes back over the calls after the last body. If it comes to a receiver, the finding is DROP03 or FINISH03 at the write or at the input of the call, with the declaration of the method.

    @drop end(this: mut<R>): void { reset(this); }      // DROP03 at `this`
    function reset(r: mut<R>): void { r = new R(); }

**Suspension** needs to know which places live across it. [Part 9](../09-concurrency.md#5-what-lives-across-a-suspension) finds them while it goes forward, at the use.
