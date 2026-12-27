# 3. Loans and releases

How loans and releases look in JavaScript. The rules are in [part 3](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/03-ownership.md) of the specification. What is released, and when, comes from the verified facts of `Program`. Nothing here decides about ownership.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/loans/addresses | the answers: direct or address, the key, slots that are kept in an array, and the loans of each body that only name a place | |
| layout/loans/edges | which edges of `LoanFlow` JavaScript follows, and the key and the slot of each loan that begins at a place | where loans go: `LoanFlow` of the frontend |
| layout/loans/forms | what follows from these edges: which nodes need an address, which keys reach them, which variable a closure assigns | |
| layout/loans/key | what is known about a key: nothing, one constant, different ones | |
| layout/loans/place | what a slot of a body stands for: a loan that only names a place, a capture that is never assigned, a temporary | what an operation reads: `core/bodies/inputs` of the frontend |
| layout/model/place | the storage of a place, the type after each step, the type of a function or an interface value | expressions |
| emit/operations/transfer | `Move`, `Copy`, `Borrow`, `Write` | |
| emit/values/place | a place as an expression, or as base and key | |
| emit/releases/release | releases as statements, which function releases a type | when a list applies |
| `Releases`, `Exits`, `Regions` and `Cases` of the frontend ([part 24](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md)) | the lists of a body without the releases that do nothing, the exits of each operation, what the `try` of a scope contains, and the number of each exit | statements |
| emit/releases/flags | the variables of flags, and the assignments on their edges | |
| emit/releases/tails | a whole list of releases as one statement, once for each list and what follows it | what one release does, and when a list applies |
| emit/control/scope | which list applies on each way out: the exits of an operation, the number, the `try` around a region | what one release does |
| emit/releases/handler | the `try` of a scope with its handler, and releases in place | which list applies |
| emit/releases/unwind | the release function of a type, and the step of one whose values can own each other ([section 9](#9-deep-structures)) | who calls it |
| runtime/release.mjs | the loop over the pending work | |

## 2. The forms of a loan

A loan for reading is the value. Nobody can change the original while the loan lives, so it makes no difference whether a number is copied.

A loan for change is one of two:
- **Direct**: the object itself. It is enough if only fields or elements of the referent are written.
- **Address**: two values, a base and a key, so that `base[key]` is the storage. It is needed if the referent can be replaced as a whole.

    function advance(pixel) { pixel.red = pixel.red + 1 | 0; }        // direct
    function raise(base, key) { base[key] = base[key] + 1 | 0; }      // address
    raise(pixel, "red");

**Where a place is.**

| End of the place | Base | Key |
| --- | --- | --- |
| field | object | name |
| element | array, or `data` of a list of `uint8` | index |
| arm of a tagged union | the union object | `"value"` |
| absence, arm of an untagged union, arm that is a tagged union itself | as the place before it | |
| value in a `Shared` or a guard | the runtime object | `"value"` |
| referent of a loan with an address | its base | its key |
| slot | an array with one element that holds the slot | `0` |

A slot is kept in such an array only if a loan with an address starts at the slot itself and does not only go into a closure. A closure uses the variable of the function around it.

A loan with an address in a field takes two fields. The second has the name of the field with `_key`, and a number if a written field has that name. A result with an address returns the base and puts the key into element 0 of an array that is passed as the last input, the convention external functions have already. The caller creates one such array per activation, `const keys = []` at the beginning of the body, and reads it directly after the call: `find(row, keys)[keys[0]]`.

## 3. Which form a loan gets

**What the frontend answers.** `LoanFlow` ([part 0](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/00-core-and-program.md) of the specification, section 7) has a node for everything that is lent or that holds a loan, an edge from each loan to what comes from it, and for each node whether something replaces everything that the loan refers to. All functions that are used as a value of one function type share the nodes of that type, and all implementations of an interface member share its nodes. `layout` does not follow a loan from operation to operation. It reads the operations once, to see which capture is assigned (`layout/loans/place`), and it adds only what is a fact of JavaScript:

| Question | Where | Why it is not in the frontend |
| --- | --- | --- |
| Which edges pass an address on? | `layout/loans/edges` | A loan for reading is a value, and the arm of a union with a tag has a storage of its own. Both follow from the forms of this target. |
| What is the key? | `layout/loans/edges`, `layout/loans/forms` | A key is the name of a property. |
| Which loan only names a place? Which variable does a closure assign? | `layout/loans/place`, `layout/loans/forms` | It says that no variable and no address is written, because the output repeats the place. |
| Which inputs get a key from outside? | `layout/loans/forms` | A caller in JavaScript passes a base and a key. |

**The edges that count.** `layout/loans/edges` stops an edge if

- one of its nodes is a slot or a field with a loan for reading, a slice, or a value while it is released. The first two are the value: nothing puts another slice in the place of a `mut<Slice<T>>`, so it is never an address. For the last `emit/releases/release` puts the object into an array if the hook needs an address.
- it lends a part of a list, an array or a slice. The part is an object of its own, and nothing replaces what a loan of it refers to.
- it lends a place that has a storage of its own after the last loan on the way to it (table "Where a place is" above). Then the new loan has another base and another key. Only the referent of a loan, absence, and an arm without a storage of its own leave the loan as it is.

**Address.** A node needs an address if

- the frontend says that everything it refers to is replaced through it, or
- an edge that counts leads from it to a node that needs one, or
- it belongs to a function without a body. A native file always gets a base and a key for a place, and a library has no such loans.

A function that a caller outside the program can use passes the key as well if it has an address, whatever its callers inside do. The rule for these callers is in [section 3](#a-caller-outside-of-the-program).

This is computed backward along the edges until nothing changes. So a function gets an address only if it, or something it calls, replaces the value.

A function value that can cross the boundary in either direction has the same convention for places as a native function. The frontend joins its type to `outside`, including through a container or another function. A place then needs the base and a varying key even when every internal call uses the same field. A loan for reading is still the value. A function type that stays inside the program can still omit a constant key or use a direct loan.

**Keys.** If all loans that reach a node have the same constant key, the key is not passed. This is computed forward along the edges that count: no key yet, one constant, or different ones. A key begins where a loan of a place with a storage of its own begins. Typical is `"value"` or one field name. Only a constant key or a varying key enters the work list. A node that has learned nothing yet sends nothing to its successors.

An interface value is a node of its own, one for each interface, because the function gets the loan inside the value and not a loan of the value. The node passes its loan on to the receivers of the functions. A call through an interface therefore makes no edge from its first input. The only origins of a new interface value are the object itself (`owned` of `LoanFlow`) and a loan for reading. Both give the node the constant key `0` when the functions need an address. A loan in a field of this object keeps its own key.

**Passing a loan on.** The storage that takes a loan can need less than the one that gives it. The three cases are the same for a store, a move, an input and a result:

| Taken by | From an address |
| --- | --- |
| a loan that is direct | `base[key]` |
| an address with a known key | the base |
| an address with a passed key | the base and the key, as a literal if the giver knows it |

A direct loan never goes into an address, because then its own node would need one.

**A loan that only names a place.** The frontend borrows the place of `row[next()] += 2` once, because its base and its index are computed once. It reads and writes through this loan. Such a loan is never a value, so it needs no address and no variable. It stands for the place, like a loan for a closure ([part 4](04-functions.md#6-function-values)):

    i += 1;                 // i = i + 1 | 0;
    row[next()] += 2;       // const $1 = next(); row[$1] = row[$1] + 2 | 0;

`layout/loans/place` finds these loans: temporaries that one `Borrow` for change writes, that no operation takes, and from which no operation makes another loan for change. The first input of `replace value` counts as not taken (`BuiltIn.replaces()`): the call is a write of the whole place, for the forms and for `emit/slots/homes`. No other access can change such a place, or the path to it, while the loan lives (part 0 of the specification, section 3). So nothing in it needs a constant, except the temporaries that hold an index or the beginning of the path.

For the forms such a loan passes on what it needs without needing it: if the whole referent is written through it, the loan that its place goes through needs an address. A variable whose loan it is needs none and is not kept in an array. For `emit/slots/homes`, a write of the whole place of such a loan is a write of the variable, and each use of the loan mentions the variables in its place.

### A caller outside of the program

This is the rule for JavaScript that calls an exported function itself. The manifest says for each input and for the result which of the two forms it has.

| In the manifest | What it is |
| --- | --- |
| `Direct` | the value. The function can change an object or a list that it gets, and the caller sees it. It never puts another value in its place. |
| `Location` | a place: a base and a key, so that `base[key]` is the value. The function can put another value there. |

1. **An input that is a `Location` takes two arguments**, the base and the key, in the position of the input. The base is any object or array that has the value under this key. The key is always passed, also if every call inside of the program has the same one. For a value in a variable, `const cell = [value]; put(cell, 0); value = cell[0];` does it.
2. **A result that is a `Location` needs one argument more**, after all others: an array. The function returns the base and puts the key into element 0 of the array: `const keys = [null], base = pick(…, keys); base[keys[0]] = value;`. The compiler gives the array its one element at the start of the calling frame and reuses it for the next call. This avoids growing an empty array for one key. The function writes the key before anyone reads it. An external caller can still supply an empty array.
3. **The caller answers for the place.** It exists before the call and keeps a value of the declared type. Two inputs of one call do not name the same place or a part of it, if one of them is for change. The compiler proves this for its own calls and does not check it here.

A loan is a `Location` only if something in the program replaces the whole value through it. So a change of the body of a function can change the form, and a caller reads the manifest of the output that it loads. A loan for reading is always `Direct`. A result for change that nothing in the program writes to as a whole is `Direct` too, and for a number that is the number alone.

`LoanFlow` does not know these callers. It lists the exported functions apart, and `layout/loans/forms` begins a key that varies at each of their inputs and results. External functions have the same rule in the other direction: the program gives them a base and a key.

## 4. Loans that can be missing

A loan for reading that can be missing is the value or `null`. A loan for change of an object is the object or `null`.

`m.get(k)` of a map gives a loan that can be missing. The slot of the `Find` holds the entry, or `undefined` if there is none, and that is what the test asks. The value is read from the entry behind the test ([part 2](02-values.md#8-maps-and-sets)). So a value that is itself `null` is not taken for a missing one.

Absence in a place leaves the place as it is ([section 2](#2-the-forms-of-a-loan)): after a test, a loan of `T | null` for change is a loan of `T` with the same base and key.

## 5. Checks of loans

JavaScript checks nothing about loans. That they do not outlive their source and do not overlap is proved by the shared compiler, and there is no second check here. That the output keeps to the proof is tested:

Random programs of functions that pass loans on, replace values and write fields. The result is compared with an interpreter in which every loan is an address. `test/layout/loans/loans.test.mjs` does this, also with function values, interfaces, returned loans, loans in fields and closures.

The last access to a place that a loan names can be later in the output than in core only where section 3 allows it: nothing else can change such a place, or the path to it, while the loan lives.

## 6. Moves, stores and exchange

**A move** is the value of the place. Nothing is written into the place, because the facts say which owners are left. A `Move`, `Copy` or `Write` of a storage that holds a loan with a key moves both values. A read or a loan for reading can start at a module constant. A write, the place of a loan for change, a capture and the storage of a release start at a slot. The place layout checks this requirement and identifies a write of the whole slot by its empty path.

**A store.** The new value is computed first, then the previous one is released, and then the new one is stored. If the computation fails, the old value is still there. If the release can throw, the store is in a `finally`, because after an error the place holds the new value.

**`replace value`** reads the place and then writes it:

| Operation | Output |
| --- | --- |
| `replace value` | the place itself: `const old = this.count; this.count = 0;`, or only the assignment if nobody uses the result. Behind a loan with an address the place is `x[x_key]`, as for a `Write`. |

`exchange` of two elements is a function of the runtime, which checks both positions first ([part 2](02-values.md#6-lists-and-slices)).

## 7. Releases

A release that is plain is skipped: the garbage collector does it. What remains is a table: for each scope, the releases on each edge out of it. The root scope has no `Scope` operation. Its body is the root block, and it is written like every other scope: it owns the inputs.

**Lists.** A list of the core is its first release and the list after it, and lists share their ends. `Releases` of the frontend gives a number to each list without the releases that do nothing. Equal lists have one number, and the rest of a list has a smaller number. So a question about all lists is answered in one pass over the numbers, and a question about one list in one step: whether it is empty, whether one of its releases can throw, whether another list is its end.

**Lists that several exits have.** What a release writes depends on the step and on the variables of the body, and not on the exit. So `emit/releases/tails` writes each list once, as a `Tail` of the tree: the first release and the `Tail` of the rest. An exit out of several scopes has the list of the inner scope and then the one of the next scope. The key is therefore the number of the list and the row that comes after it. For N owners and N exits the tree gets N rows for the releases, and not one row for each release of each exit. The release before a write is not in it, because it treats the flags in another way, and neither are the groups of a handler that tests a number.

**The root scope** has no operation in the core. Its body is the root block, and `Outline` gives this block the mark of the root scope. From there it is treated like any other scope: its owned inputs, locals and temporaries are released on the edges out of it, and it can have a `try`. The last `return;` of a function without a result is not written, because the function ends there anyway.

**Normal ways out.** At the end of the scope and before a `Leave`, the releases are written in place. A returned value that is not constant gets a name first.

**Failures.** The operations with something to release if they fail are put into one `try`. It starts at the first such operation and ends with the last one, so `const` declarations and the last call often stay outside:

    const input = open(path);
    let size;
    try {
        size = measure(input);
    } catch (error) {
        close(input);
        throw error;
    }
    return combine(input, size);

If the operations in the `try` have different lists, a variable remembers which one applies. It is a number that is assigned before an operation whose list differs from the one before. After a join, and at the beginning of a loop, the number is known only if it is the same on every way; otherwise it is assigned again. The lists are merged into one sequence, and each release is tested against the number:

    } catch (error) {
        if (state > 0) close(second);
        close(first);
        throw error;
    }

Such a sequence exists if every list is the end of the next longer one. Otherwise the handler has one branch for each list.

**`finally` instead of `catch`.** Used in three cases, and then it covers the normal ways out too:
1. all edges out of the scope have the same list, which gives the shortest code;
2. the body can be closed while it is suspended. Closing runs `finally` but no `catch`. After a failure of the suspended operation the scope releases the same (part 0 of the specification, section 5), so one number is enough for both;
3. a `Leave` crosses a written `finally` inside the scope. Its releases have to run after that.

Measured with two owners, a normal run (J11): `finally` in two levels 6.1 ns, one `catch` with a number 7.1 ns, one `finally` with a number 8.2 ns, one `finally` that tests the variables 10.1 ns, no protection 7.5 ns. The differences are close to the noise. One block with a number has the smallest code and is correct in every case, so there is no second form.

**Which form an edge needs.**
- A `throw` is a failure. Its releases are in the handler and not before the statement, because the handler would catch the error and release again.
- A `finally` reaches to the end of its scope. After it the owners would be gone, but the operations that follow can still use them.
- If a `return`, `break` or `continue` goes through the `finally` of an inner scope, the scopes around it release in a `finally` as well. In place they would release before the inner one.
- If a release in place can throw and is inside the `try` of the same scope, the number is set to the empty list before it.
- If a `Leave` goes out of a written `try` that has a handler, and one of the releases there can throw, the scopes outside of this `try` release in a `finally`. In place, the handler would catch an error of a scope that is outside of it, or it would run after the outer owners are gone.
- `clear` and `resize` of a list release elements when the rest of the operation is done. If that can throw, the operation has an edge `released` in its own scope, like a `Write` with a previous value. Its numbers are set before the call.
- The core gives an operation a `released` edge if a release after it can fail. For the scopes around, it is a failure like any other, and their numbers are set before that release. If the closed types have nothing to close there, the edge is left out.

**Values across the `try`.** Open expressions get their names before the `try`. A value that is computed inside and used after it gets a `let` before the `try` and an assignment at its end.

**The number.** Each operation in the region needs a case: the list for `finally` and the list for `catch`. Equal cases have one number, the shorter list the smaller one. An operation that cannot leave the scope needs no case, so it leaves the number alone. A loop, and a written `try`, forget the number only if an operation inside gives the variable another one. That is not only an operation with a case of its own. A `return` whose list is written in place sets the number of the empty list before it, because the `try` of the same scope would catch an error of the list. That error can lead to a handler or a finalizer inside of the scope, and there the variable has this number. `Numbers.at` is the one answer for both: the number of the variable at an exit. The start of a handler, a finalizer or a round asks it, and so does the end of a finalizer for the number that it gives back. `Numbers.placed` says beside it whether the list of the exit is written in place.

    try {                                  // the `try` of the scope around, with `state`
        try { …; state = 0; t.close(); return first; }
        catch { …; state = 1; next.close(); return second; }     // `state = 1` is needed: it can be 0 here
    } catch (error) { if (state > 0) release(second); throw error; }

**The number after a written finalizer.** A return or an error that waits for a finalizer still has its number when the finalizer ends, and the scopes around it release by this number. An operation in the finalizer can set another one:

    const x = open(1);
    try { const y = open(2); }        // an error waits with the list x
    finally { step(); close(move(x)); more(); }   // `more()` can fail when nothing is left

So a finalizer that contains an exit of the scope gives the number back at its end. If all edges that wait (`OperationFacts.continuations`) have the same number, this is an assignment of the constant. Otherwise the variable is saved at the beginning of the finalizer.

The shared `ReleaseFlags` in `program/targets/flags` lists which flags are needed per scope, which changes occur at an operation and which guards can be read again after a release. JavaScript omits the release steps for its dedicated iterators, which it closes itself. The backend chooses names and writes the declarations and assignments.

**Conditions inside a list.** `ByFlag` and `Either` use a boolean variable that is assigned on the edges of the flag. An assignment on the edge of a failure is made before the operation. After it the variable gets back the value it had, from a constant. The variable of a flag is declared with its start value where the scope of the flag begins, before the `try` of this scope. In the body of a loop this happens in each round, so a flag never keeps the value of the round before. The flags of the root scope are declared at the beginning of the function.

If the release of an exit depends on a flag, it clears the flag, because the flag can be read again: a `break` in a finalizer abandons a result, and a later `return` stores another one. The assignment is left out if the exit belongs to the scope of the flag, because nothing reads the flag afterwards. The release before a write does not clear the flag; the edge of the write sets it.

    if (flag) { flag = false; close(result); }

A change with `unless` becomes `pair = other ? pair : true`, or `false` for one that clears. It uses the value that `other` had before the operation, so on one edge the changes with `unless` are written before the plain ones.

**A type.** `cleanup(type)` becomes a function: the hook, then the parts in the given order. It exists once per module that needs it. A release that has only a hook is a direct call of the hook. If the hook takes an address, because something below it can replace the whole object, the function puts the object into an array of one element, and the parts are those of the object that is in it after the hook.

| Type | Release |
| --- | --- |
| class | the hook, then the fields |
| array, list | the elements, the last one first. For the direct case below, read each element by index. Otherwise take each one out before its release: `while (value.length !== 0) release(value.pop());`. If the release of an element can throw, `cutList(value, 0, release)` of the runtime. |
| union | the active arm |
| `Shared` | `if (leave(value))`, then the payload |
| map | `clearMap(value, release)`, if the values have something to release |
| task, async sequence, sequence | observe and release a late result, request iterator return, call synchronous `value.return()` respectively ([part 5](05-tasks-and-threads.md#6-closing)) |
| function | `value.release()`, if the closure has one |
| interface | `value.release(object)`, if the class has something to release. `object` is `value.value`, or what the address in it names. |
| guard | `unlock(value, store)` |

**Small local arrays.** At an unconditional exit release of a whole local fixed array
with one to eight elements, the array is dead. For a nonthrowing element release,
emit a call per index in descending order. No observer can see the length afterwards.
Require an owned local with no captured or indirect storage. A write, a conditional
release, a field, a list, a borrowed array or any possibility of a failing release
keeps the general helper, including its removal of each element before the call.

## 8. Releases that fail

**A known function.** `Releases.fails(step)` of the [shared compiler](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md#the-releases-of-a-body) decides whether later releases need protection. A function with a known nonthrowing release still runs its cleanup. A different function of that type that can throw changes nothing at this step. The writer records a statement and whether it needs protection together. The last group of a handler already protects its own releases and has no later group to protect.

**A release that can throw.** Closing a synchronous sequence can throw from a written finalizer. A late task outcome has no synchronous caller. The verified list still governs the order of the remaining releases.

    try { sequence.return(); } finally { close(file); }

The error of a close is passed on, and a written handler catches it like any other error. It replaces an error that was on its way. A hook that has thrown does not run again: an operation that replaces or removes a value leaves the place without the old one, as described below. Every other release cannot throw and is written without protection.

**A return whose releases fail.** Nobody gets the result then, so a scope has one more exit, `(return, released)`, which releases only the result (part 0 of the specification, section 5). If the error leaves the function, this is the root scope, and the exit comes after the list of the `left` edge, also if the release that failed belongs to an inner scope. If the error stops at a written `try`, it is the scope of the body of this `try`, or of its handler, and the result is released before the handler or the finalizer begins. The emitter does the same for both:
- If the root releases in place, the `left` lists of all scopes are one sequence before the `return`, in which each release runs even if one before it has failed. The `try` of the root contains the `return`, and before the sequence its number is set to the case of the result.
- If the root has a `finally`, one number stands for both lists of the return. The `finally` releases the first list. A handler around this `try` releases the second one, because an error can only come out of the `finally` after its list:

      try {
          try {
              state = 1;
              return result;
          } finally {
              try { if (state > 0) sequence.return(); }     // can throw
              finally { close(file); }
          }
      } catch (error) {
          if (state === 1) drop(result);
          throw error;
      }

## 9. Deep structures

A chain of any length is released: the release of a type whose values can own each other uses no native stack that grows with the depth. `Releasing.group(type)` of the frontend names these types ([part 24](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md) of the specification, section 8). Every other type keeps the function of [section 7](#7-releases).

**The step of a type.** A type of a group gets two functions, both written by `emit/releases/unwind`. The step releases one value and leaves what comes back to the group in a list of pending work. The release of the type starts the loop:

    function release_Node(value) { unwind(step_Node, value); }
    function step_Node(value, work) {
        end(value.file);
        work.push(step_Next, value.next);
    }
    function step_Next(value, work) { if (value !== null) step_Node(value, work); }

`unwind` is in `runtime/release`:

    export function unwind(step, value) {
        const work = [];
        let failed = false, error;
        for (;;) {
            try { step(value, work); } catch (found) { failed = true; error = found; }
            if (work.length === 0) break;
            value = work.pop();
            step = work.pop();
        }
        if (failed) throw error;
    }

**Order.** It is that of the plan: the hook, then the parts in their order, each one with everything below it.

- The parts before the first one that comes back are released in place.
- From this one on every part goes into the list, the last one first, so that the first one is taken out first. A part of another group, or of none, goes there with its public release.
- If the hook or a part in place can throw, the parts are put into the list in a `finally`. The loop goes on after an error and throws the last one at the end, as [section 8](#8-releases-that-fail) wants.

| Type | Step |
| --- | --- |
| class, record | the hook, then the parts as above |
| array, list | if it is not empty: it goes into the list itself, and above it the element that it has popped |
| map | `spreadMap(map, step, work)`: all its values go into the list, the last one on top, and the map is empty |
| union | the step of the active arm, as a call. An arm is no union, so this goes one deep. An arm that does not come back is released in place. |
| `Shared` | `if (leave(value))`, the value inside goes into the list |
| `Mutex` | the value inside goes into the list. The mutex itself needs nothing. |
| function | `step(work)` of the closure, if it owns something |
| interface | the entry `step` of the table, with `(value, work)`. The table has it in place of `release`. For a class outside of the group it is the release of the class. |

A closure of such a type has `release` as well, because a native file that keeps one may call it. It is the same function of the runtime for all, `unwindClosure`, and starts the loop with the closure itself.

A task or sequence does not join a recursive release group through its result. The promise delivers its value later. The platform stack bounds nested calls of synchronous generator return.

**Long chains.** `test/emit/releases/chains.test.mjs` exercises chains up to one million nodes
with a hook before or after the rest. The earlier measurements are recorded in
[the measurement log](../measurements.md#2-results).

## 10. What the platform releases by itself

The garbage collector frees all memory, so most releases of `Program` are plain and have no output. `Releasing` of the frontend marks the types whose release does something. `layout/layout` names the types of the library for which JavaScript has something to do. So a release remains for a class with a hook, every `Shared`, task, sequence and guard, a function type with a closure that owns one of these, and everything that contains one of these. A `Weak`, an `Atomic`, a `Mutex` and an error need nothing themselves.

## 11. Tests

1. **Releases.** Random bodies with owners, and a function that fails at a chosen call. For every way out, each owner is released once and in the order of the table. This runs with ordinary functions, synchronous sequences closed at each yield, and written `finally`.
   Releases that throw are part of it: the others still run, and the last error arrives. If the body fails with E and then the releases A and B fail, the error is that of B. A test has this case for an ordinary function, for one with releases inside of each other, and for a synchronous sequence that is closed.
2. **Loans.** Section 5.
3. **Long chains.** `test/emit/releases/chains.test.mjs`: 1,000,000 nodes of a class, 200,000 nodes through a union, a list, an array, a map, a `Shared`, a `Mutex`, a closure and an interface, each with the hook before and after the rest of the chain, and with two releases in the middle that fail: every hook runs once, in the order of the plan, and the last error arrives. Random values of a class with several such fields are compared with the order of the plan and its last error.
4. `test/emit/releases/nested-releases.test.mjs`, `test/emit/control/pairs.test.mjs`, `test/emit/releases/given-away.test.mjs`, `test/emit/frame/bodies.test.mjs` and `test/emit/control/conditions.test.mjs` compare programs with releases with a model of the language ([part 8](08-tests.md#2-groups)).
