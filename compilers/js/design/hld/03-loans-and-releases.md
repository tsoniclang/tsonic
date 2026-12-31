# 3. Loans and releases

Use the [typed bodies](../../../shared/design/hld/bodies.md) and selected loan facts. Choose the JavaScript representation and spelling here.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/loans/forms | direct value or address ABI | propagation of loans |
| layout/loans/place, layout/model/place | typed location and native address | lifetime |
| emit/frame/bindings | one native home per selected binding | choosing acquisition order |
| emit/frame/events | event and context lookup | deriving control |
| emit/expressions/places, emit/values/place | selection, observation, saved key and native storage | access policy |
| emit/statements/stores | replacement and installation | selecting the old end |
| emit/statements/exits | native transfers and arrival | destination |
| emit/cleanup/entries | projected entries and initial conditions | finding lifetimes |
| emit/cleanup/ordered, emit/cleanup/general | native syntax for the supplied plan | deriving any suffix |
| emit/cleanup/ends, emit/cleanup/release | guard changes and native work | action order |
| emit/cleanup/unwind, runtime/release.mjs | type helpers and iterative unwinding | which types own one another |

## 2. The forms of a loan

`Own` passes the prepared value. `Read` passes the stable value or reference. Keep its backing in the caller where the support outlives that value. A direct read of a scalar can use its bits while the underlying right remains live. Never turn an owning or change access into a read.

Use [change inputs and hooks](#change-inputs-and-hooks) for a stable object input. Every other replaceable `Change` input uses base and key. A slice descriptor does not lend a replaceable slot (part 2 §6). At a foreign boundary [part 6](06-libraries.md#values-of-a-native-file) can adapt a contents-only view. The same convention works on a method, a returned location and a callback without discovering connections among callers. Within a body use the place expression directly.

    function raise(base, key) { base[key] = base[key] + 1 | 0; }
    raise(pixel, "red");

**Where a place is.**

| End of the place | Base | Key |
| --- | --- | --- |
| field | object | name |
| element | array, or `data` of a list of `uint8` | index |
| arm of a tagged union | the union object | `"value"` |
| absence, arm of an untagged union, arm that is a tagged union itself | as the place before it | |
| block slot or interior field | retained backing | evaluated index or field key |
| referent of a loan with an address | its base | its key |
| slot | an array with one element that holds the slot | `0` |

Use one cell for a root whose address is needed by a reached Change borrow of the whole root. Use that cell also in a capture. An incoming address already supplies both words.

A single-definition temporary that only names a place needs no address of its own. A mutable built-in receiver acts on that place in this body. Retain the original base and saved key through evaluation of the later inputs. Only a replacement writes the binding itself. For `xs.push(next())`, change the original list after evaluating next. For a captured, forwarded or independently taken loan use the full address convention. Calls keep both words wherever the selected input needs an address.

A loan with an address in a field takes two fields. The second has the name of the field with `_key`, and a number if a written field has that name. A result with an address returns the base and puts the key into element 0 of an array that is passed as the last input, the convention external functions have already. The caller creates one such array per activation, `const keys = []` at the beginning of the body, and reads it directly after the call: `find(row, keys)[keys[0]]`.

### A caller outside of the program

The manifest reports Direct for an owner or a read and Location for Change. A caller passes the original JS value for Direct. For Location it supplies the base immediately followed by the key. For a Location result it supplies the trailing key array even when ignoring the return. Read its key before a subsequent call reuses that array. Passing mode grants no public end. Apply part 1 at the export.

## 3. Which form a loan gets

Choose once from `Facts.loans`, the closed formal, `Use.access`, `Use.support`, `Result.origins` and the supplied storage requirements. A scalar stable read can use its bits when it needs neither identity nor a returned location. Preserve the backing, part, rights and selector for every live reborrow. Save the returned key before another call can reuse its key array.

### Change inputs and hooks

Use a stable object directly only when the selected formal permits it and there is no replacement, required address, loss of target or incompatible caller. Updating `c.n` can mutate that object. Replacing `c` requires a location. Apply the same contract at definition, invocation, reborrow and hook. An unknown or outside caller uses the declared ABI. Read the supplied change, replacement, comparison and propagation facts without building a local loan graph.
## 4. Loans that can be missing

Test the delivered absence discriminant. Only the present branch forms a referent, which may itself hold null. Keep the outer discriminant separate from the referent and never test its truthiness.

## 5. Checks of loans

Compare generated calls with direct JS reads and writes. Exercise two reads, a returned key, a reborrow, a capture and a projection read by a finalizer. Retain the supplied backing through its last use. The JS writer performs no loan legality check.

## 6. Moves, stores and exchange

Select a destination once. Keep the original base and key through checks, callbacks and waits. `SelectOnly` forms a location without a load. A MoveValue transfers ownership at its handoff. A CopyValue obeys the selected copy rule. For exchange, evaluate both locations and complete both checks before either write.

A Store tests `condition.old` as directed, including presence separately from truth. Evaluate the right side only in the writing arm. For Update keep `old` before `right` and `compute`. At replacement, use `Outcomes.replacement`. When absent, install directly. Otherwise issue the installation only at the supplied `Entry.install`, even on a failed old end. No installation follows arrival. Keep an acquired replacement alive across suspension and release it on the specified abandonment path.

## 7. Releases

Read `body.cleanup([])` once after choosing the native homes. The engine reclaims storage. Hooks, expiry, unlock, lost values, producer close and held offers may still require work. The projection supplies a region by scope and an entry by transfer. Make the following choice locally.

* With a null region or NoWork emit no cleanup finalizer. Still apply changes and the supplied onward transfer. An authored finally remains a source statement.
* For Ordered use one native `try/finally` for the protected interval, starting at the supplied OrderedStart. For a single unconditional fallthrough the ends can follow the body directly. Keep later acquisitions inside the interval in which they become due. Emit the ordered suffix once. Inside the finalizer protect remaining work from a failing end, nesting only around a fallible part with a nonempty suffix. Successive unconditional ends stay straight-line.
* For General use labelled blocks following the given StepRef, conditions and successor identities. Share each continuation by its supplied key. Save a pending payload only when a native transfer cannot carry it through the specified displacement. No runtime graph, action interpreter or suffix comparison.

Ordinary scalar code should have no cleanup syntax. A scoped resource normally needs Ordered. Expect General only for supplied non-linear work such as different residual paths on loss of a pending owner. These expectations select no paths.

### Protected work

Initialize guards from `Region.initial`. At each departure sample `Entry.sample` before departure or entry changes. Apply both lists once in that order respecting `Change.unless`. A skipped end skips its before changes too. Clear an active duty before entering its end. Use independent samples on subsequent entries. Keep conditional acquisition separate from a nullable payload. Close a held offer only while it belongs to the producer.

## 8. Releases that fail

Preserve the pending reason, payload, destination and fault origin through each protected region. `Entry.failure` supplies PassOn, EnterCleanup or Handler. Propagate directly, enter the named cleanup or use the full handler transfer respectively. A local catch is present only for a selected handler or necessary native recovery. Never infer handler eligibility from lexical proximity.

For Ordered run all remaining due ends after a failure. If the body fails with E and two successive ends fail with A and B, B escapes. Use `onFailure` after the suffix, or `success` on normal completion. For General take `Action.failure` to its exact residual work. A displaced result follows its own end before the onward transfer. An error during producer close must bypass any catch excluded by the closed path.
For a direct end outside a recursive group, follow a hook-free object through its only field requiring an end. The field access replaces a forwarding call. Stop at a hook, another active part, a different shape or a recursive group. Never expand a branching cleanup into all call sites. A block uses the runtime free function for both a direct end and a callback. A step queued by a recursive owner can also reach a block. Its body performs that same direct end.

## 9. Deep structures

Use the selected ownership group even for plain members. Read Finish, Visible, hook and end failure from `Facts.contents`. Register each needed helper before its callees. Recursive ends of fields, lists, unions, interfaces and captures use an explicit stack in P0 cleanup order. A hook that releases a value itself, including Rc, Arc and Map, uses ordinary nested calls. Its depth is subject to the native stack limit. Never derive groups from helper calls.

Pass the caller executor last when selected by the release demand of the
type. Carry it through the existing work list loop and through every
selected hook, including when releasing after failure. A callback that
accepts only the value captures the executor for its selected end. The
work list stays separate from the executor. No release discovers an
executor through global state.

**Step of a type.** For each recursive helper generate a step. Use the same work list throughout. With file before next in the plan, write

    function release_Node(value) { unwind(step_Node, value); }
    function step_Node(value, work) {
        try { end(value.file); }
        finally { work.push(step_Next, value.next); }
    }
    function step_Next(value, work) { if (value !== null) step_Node(value, work); }

The loop in `runtime/release.mjs` runs each step.

    export function unwind(step, value, executor) {
        const work = [];
        let failed = false, error;
        for (;;) {
            try { step(value, work, executor); } catch (found) { failed = true; error = found; }
            if (work.length === 0) break;
            value = work.pop();
            step = work.pop();
        }
        if (failed) throw error;
    }

Preserve the hook and part order. Schedule pending work last first on the stack. Put any remaining work in a `finally` when the current step may fail. Dynamic steps receive the same stack. For direct nonrecursive work a local call suffices.

| Type | Step |
| --- | --- |
| class, record | the hook, then the parts as above |
| array, list | if it is not empty: it goes into the list itself, and above it the element that it has popped |
| union | enqueue the actual payload's step, if any |
| unopened interior cell | transfer its live element to the pending work before advancing |
| function | `step(work)` of the closure, if it owns something |
| interface | reserved `step(value, work, executor)` for group work or `release` for direct cleanup. Neither is a requirement key. |

A closure of such a type has `release` as well, because a native file that keeps one may call it. It is the same function of the runtime for all, `unwindClosure`, and starts the loop with the closure itself.

Use the supplied group for tasks and sequences. A later promise delivery has its own end. Bound nested synchronous generator returns by the platform call stack.

**Long chains.** `test/output/emit/releases/chains.test.mjs` exercises chains up to one million nodes
with a hooked field at either end of the declaration order. The earlier measurements are recorded in
[the measurement log](../measurements.md#2-results).

## 10. What the platform releases by itself

The collector reclaims storage. For `const x = [1, 2]` with Storage alone, print no cleanup. For a file inside an array, keep its Cleanup even if no JS code reads the array again. Never rely on a finalization callback. A null work list still transfers control.

## 11. Tests

1. **Releases.** Random bodies with owners, and a function that fails at a chosen call. For every way out, each owner is released once and in the order of the table. This runs with ordinary functions, synchronous sequences closed at each yield, and written `finally`. Return either of two owners and replace a third inside `finally`. Fail the old end. Check the selected result is lost, the new value installed and all owners ended once. Also close a suspended producer there.
   Releases that throw are part of it: the others still run, and the last error arrives. If the body fails with E and then the releases A and B fail, the error is that of B. A test has this case for an ordinary function, for one with releases inside of each other, and for a synchronous sequence that is closed.
2. **Loans.** Section 5.
3. **Long chains.** `test/output/emit/releases/chains.test.mjs`: 1,000,000 nodes of a class, 200,000 nodes through a union, a list, an array, a user container, an interior cell, a closure and an interface, each with a hooked field declared before or after the recursive field, and with two releases in the middle that fail: every hook runs once, in the order of the plan, and the last error arrives. Random values of a class with several such fields are compared with the order of the plan and its last error.
4. `test/output/emit/releases/nested-releases.test.mjs`, `test/output/emit/control/pairs.test.mjs`, `test/output/emit/releases/given-away.test.mjs`, `test/output/emit/frame/bodies.test.mjs` and `test/output/emit/control/conditions.test.mjs` compare programs with releases with a model of the language ([part 8](08-tests.md#2-groups)).
5. `test/output/emit/releases/chains.test.mjs` counts emitted end calls in one straight exit for 10, 20 and 40 fallible owners. The count grows linearly. Check the order and last error with no failure, one and several, including a pending return.
