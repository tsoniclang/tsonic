# 3. Loans and releases

Read the checked slots, places, control flow, releases and verified bodies through P24 structure and control. Choose JS syntax and storage here.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/loans/addresses | storage needed at a JS address | permission to change |
| layout/loans/forms | JS passing convention by access | relations between loans |
| layout/loans/place | expressions for supplied paths | origins and lifetime |
| layout/model/input | root binding needed for a checked use, including projected writes | access order |
| layout/model/place | the storage of a place, the type after each step, the type of a function or an interface value | expressions |
| emit/operations/transfer | `Move`, `Copy`, `Borrow`, `Write` | |
| emit/values/place | a place as an expression, or as base and key | |
| emit/releases/release | native statement for a retained action or type end | action order and effects |
| emit/frame/source | access to P0 starts, actions, ordered uses and flags | deriving new control |
| emit/releases/flags | the variables of flags, and the assignments on their edges | |
| emit/releases/routes | case and waiting bindings shared by native edges and catches | deriving the destination or remaining work |
| emit/releases/chain | common continuation of a straight run of ends in one interval | inferring a failure route from another end |
| emit/releases/tails | shared JS syntax for identical remaining work in one lexical environment | deciding which work remains |
| emit/control/scope | protected intervals and native branches | selecting the checked answer |
| emit/releases/handler | catch, finally and in-place emission | handler eligibility and failed-end paths |
| emit/releases/unwind | the release function of a type, and the step of one whose values can own each other ([section 9](#9-deep-structures)) | who calls it |
| runtime/release.mjs | the loop over the pending work | |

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

Use the slot content, supplied access and steps. `FieldStep` uses a layout key. `SharedStep` selects the common field of the active union member. `ArmStep` unwraps its tag. `TargetStep` follows the supplied loan, including a user projection. `ElementStep` uses the saved index with any slice offset. Never rerun a method or check to reconstruct the location.

For `mut<int32>` on `part[i]` pass `part.data, part.start+i`. Save this pair before any later actual is evaluated. A result that lends the location uses the returned base and the saved key. Leaf, Common and Subtree origins need no native tags. P0 origins gives their input numbering. Use the instantiated support at this call. Keep the backing, parent when needed and evaluated indices of P0 support. A stable address holds the same native base. A movable view can be projected again on the saved backing. No reconstruction from other calls.

### Change inputs and hooks

Pass a stable class object directly for field mutation when the selected loan has no whole replacement, loss of its target, required address or incompatible caller. Apply the same decision at definition, call, reborrow and hook. For `inc(c)`, assignment to `c.n` changes the object. Assignment to c itself needs its location.

Use selected LoanFlow. Seed whole replacements, outside nodes and mandatory address conventions, including unknown calls and returned locations. Follow the supplied connections towards origins, including forwards through receivers, arms, slots, captures and calls. A reborrow of a whole referent after a target step still needs its address. Stop at independent storage. A changed field alone does not require a replaceable receiver. Keep base and key on uncertain paths. A drop hook that only reads or changes fields receives the object. Preserve the owner's remaining fields and the failure continuation after the hook.

## 4. Loans that can be missing

Test the delivered absence discriminant. Only the present branch forms a referent, which may itself hold null. Keep the outer discriminant separate from the referent and never test its truthiness.

## 5. Checks of loans

Compare generated calls with direct JS reads and writes. Exercise two reads, a returned key, a reborrow, a capture and a projected value read by a finalizer. The JS writer performs no legality check. Pin keeps the path available. Unpin needs no native instruction.

## 6. Moves, stores and exchange

A return reads its operand, including an ordinary temporary returned directly
by a checked body. Only a designated result slot has a separate implicit
read at the exit. Count that read once. A call producing a returned temporary
must still supply its result to the return.

A Move transfers the native binding and the supplied flag changes. A moved arm also vacates its container. Copy uses [part 2](02-values.md#10-copies). Resolve a Write destination once. Preserve the held input while reading `replaced(start)` at Replace. FirstStore requires no old storage. Occupied holds the indicated parts. Conditional reads its flag before any detachment. Emit exactly the supplied store at Install with [permitted prefix reuse](02-values.md#growth-at-write).

For `x = fresh()` a throw before Replace cannot change x by this assignment. A failed old end still reaches the store. Native `try { end(old) } finally { base[key] = held }` works if both routes require the same Install there. Only success enters Completed(write). For builtReplaceValue use a temporary and a direct store. The old owner is returned. For exchange check both indices and swap without a language end.

## 7. Releases

Apply [protected work](#protected-work) to the projected work before choosing a native protected region.

Dispatch on P0 `cleanup(type)` using the P24 projection.

| EndKind | JS |
| --- | --- |
| NoEnd | no Release row can occur |
| Storage | omit the plain storage return. Keep control and any changes used later |
| Cleanup | call the given hook if present using one Change receiver and no result. Then run the ordered parts, even after failure |

Preserve the ordered parts of the supplied plan, including the active union payload and live elements. An unopened cell ends its element. A block gives back empty storage. A user guard is an ordinary class. For dynamic ends use the closure environment or interface table. For tasks and producers use [part 5](05-tasks-and-threads.md#6-closing).

Read the supplied start by site and active waiting and closing contexts. Use the current finalizer’s waiting selector, including its close, for Replace, Empty and branch flags as for edges. Dispatch before old work. The selected action alone supplies FailedEnd. For a possible failure or close save the affected flags outside the guarded assignments and restore on success before Completed. Use `starts` on operations and `boundaries` elsewhere. Emit Possible. Skip Impossible for Unreachable, ExcludedArm, ResolvedEffect, ProvedCheck or NoSuchOutcome. Missing answers fail.

| Site | JS position |
| --- | --- |
| EnterBody, Empty | root prologue, empty block exit respectively |
| Edge | dispatch completed after success, failed in the local catch, closed on disposal, left at Leave, yes and no on their branch and ended on exhaustion |
| Replace, Shorten | use section 6 or the detached interval of a built-in |
| Suspend | frame of [part 5](05-tasks-and-threads.md#3-where-a-frame-lies) |
| FailedEnd | catch for that action in the still current context |

Use P24 `project(body, retained)` with no extra retention for GC. Pass additional physical needs by type, place, remaining set or action id. Read work and possible failure at original ids. Follow `then`, selected arms and `FailedEnd`. Keep destination, uses, consumption and `Install` even without emitted ends. Use the guard on RunEnd, LiveParts on EndRemaining and replaced(start) at a write.

| Work | Native form |
| --- | --- |
| RunEnd | Always is unconditional, ByFlag reads its bit, IfReady claims the item home as in part 5. Skip a false guard. Clear before calling. |
| Select | one conditional. Both successful arms reach the common continuation. On failure leave the arm by its own route. |
| Install | store the held input exactly once |
| EndRemaining | cursor over the specified parts, advance before each potentially failing end |
| Lose | consume the waiting result once. Void needs nothing, a Value ends an owner or gives up the loan. |

Use the projected block’s `[first, after)` operations with descendants and listed boundary exits even at zero length. Dispatch by complete cases. Keep `Empty` at a zero-width boundary. Initialize flags in id order at each scope entry. At each start or action test guards on old bits, apply guarded then unconditional changes, including required clears before calls. `IfReady` reads item occupancy.

Whole invokes the supplied cleanup once. Range takes the saved detached interval. UnpackList owns the partition. Follow individual guarded ends, Select and changes for partial construction. Never reverse an already ordered cleanup. DescendingIndex starts at the last present index. A builtPut hit installs its held value at the end of its one-value interval on either path. A miss has no such interval.

### Protected work

Use the projected actions from part 3. If no end remains, emit the body. If there is no body, emit the selected end once. With a single normal fallthrough and no possible failure, suspension, early exit or replacement, the same end can follow the body directly if bindings keep their scope. Retain the protected region on every other path that needs it. Evaluate the returned value before cleanup. Preserve loss, installation, close before delivery, last failure and the exact handler of a failed end.

## 8. Releases that fail

Use the checked release failure facts. A nonthrowing `end(slot)` or `end(place)` can omit a catch for that occupant. A present null closure has no environment. A present closure names its proved environment. Absent proof keeps the full effect. NeverFails permits a direct call. ReleaseFailureOnly still needs the cleanup escape. WrittenFailurePossible preserves direct and cleanup paths at their respective cuts.

Use nested finally when it implements the actions. Share code only for matching bindings, changes and continuations. Otherwise catch at the failing action. Index the supplied `FailedEnd` starts by action. Set the outer case and waiting bindings from that start, with closing intact. Run its local suffix and rethrow. A later error leaves instead. Read every crossed interval in order. An empty interval cannot hide a later loss in the same scope. Finish a detached range from its saved cursor. Keep the last error.

**Case labels.** A native finally cannot enter itself. In a scope with a selector, emit a case label only for a value written to that binding. Record the pair of binding and route when writing the assignment. The handler is printed after all such writes, including catches in inner scopes. A FailedEnd handled inside this very finally still selects the outer cases. Never add a second copy of its suffix in a branch with no assignment.

**One copy of a common suffix.** In one scope interval, write a straight run of ends once when every failing end has the very same next action on success and failure, including absence, and the failure routes agree on destination, error home, waiting and closing contexts and the cut of the interval. Compare checked ids, never the text of the ends. Do not join through a Select arm, Install, Lose, a change of bindings or a different rule for error priority.

Catch only the end that can fail. Apply its own FailedEnd changes and select its outer cases only on failure. Keep one saved error with a separate presence bit, even for a thrown undefined. A later failure replaces it. After the run throw the saved error if present. Otherwise continue the original transfer. A differing suffix follows its own route as above.

For `try { return file } finally { work() }` keep the owned result pending. A handled error inside work preserves it. An escaping error can lead to Lose. Protect that end in turn with its own failure answer. Preserve the displaced payload up to the exact loss boundary in the rules for an undelivered result. [Part 4](04-functions.md#8-control-flow) maps destinations. The only special collision is P0 asynchronous iteration.

## 9. Deep structures

Use the P24 ownership group even for plain members. Read Finish, Visible, hook and end failure from `contents`. Register each needed helper before its callees. Recursive ends of fields, lists, unions, interfaces and captures use an explicit stack in P0 cleanup order. A hook that releases a value itself, including Rc, Arc and Map, uses ordinary nested calls. Its depth is subject to the native stack limit. Never derive groups from helper calls.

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
