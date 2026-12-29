# Four readings of a selected body

These are design examples. The [contract](bodies.md) fixes the inputs. Compare the [intended output](body-examples.md) separately. Lowercase identifiers below stand for concrete references in one selected host body. Each has that body's stamp. A letter such as `h` names a point by identity. No identifier carries an ordering relation.

For these four fragments take `cleanup([])`. All required ends remain. No extra native storage needs an explicit release. Each event here is reachable, with one empty context, no flag changes and no extra runtime check unless shown. A successful call continues at its supplied completion. A failing call has a failed path with its original site and pending error. All calls shown are direct with no implicit executor. The callbacks in the later finalizer of `retire` are outside this fragment.

In the writer sketches `emit` writes the given native text, `visit` emits one named child and `name` chooses a native identifier for a binding. Iterating the declared children or an ordered list of ends emits each once. Lookup of a binding, phase, region or entry is direct. There is no preparatory traversal. The following names expand to direct reads in the sketches. Each call has its own invoke point, so a child's failure can never use the parent's row.

```text
event(p)       = node(p.node).events[p.phase]     // use statement or expression according to the reference
out(p)         = event(p).outcomes                // single Outcomes here
entry(k)       = cleanup.entries[k.position]
failure(call)  = entry(out(call.invoke).failed.transfer.entry).failure
region(scope)  = cleanup.regions[scope.position]
storeEntry(st) = entry(out(st.replace).replacement)
step(ref)      = cleanup.generals[ref.plan.position].steps[ref.position]
```

Read failure only for a possible failed Path. The direct answer selects native propagation, the specified cleanup entry or a local handler. For an ordered entry emit its suffix from OrderedStart.index. For NoWork emit no local action. Successful ends continue with Entry.success. An escaping failure uses Entry.onFailure after the ordered suffix. Only a general plan uses step. A writer can name a native block at its definition and reference it before the body of that block is emitted.

## 1. Sum

Use the [positive element sum](body-examples.md#2-a-loop). Read the following values.

| Owner | Answer |
| --- | --- |
| Selected body | Ordinary, parameters [xs], result int32, fails false, initial null. Root children [declare, traverse, return]. |
| Declare | Binding total, mutable true, int32. Initial Literal 0. Scope has no cleanup. |
| Traversal | Source Read xs, Lend, readPassing. Protocol Elements with index null. Item x is a read loan of int32. Read deliver.sourceUnchanged true, deliver.access Lend and deliver.point for the acquisition event. The item has Storage.addressRequired and Storage.escapes both false. No wait and no close. Continue goes to request, exhaustion to the statement after traversal. |
| Branch | Compare with relationGreater, signed int32, CopyValue x and Literal 0. Yes enters update. No else. |
| Update | SelectOnly total, old read at old, CopyValue x at right, numeric addition on signed 32-bit integers with modeWrapping at compute. Replacement and installation have no work. |
| ReturnValue | CopyValue total, last true, return to Finish. No save, cell or selector for any of the scalar reads. |

```text
Rust writer
  emit let mut total = 0i32                       // Declare, binding.type and mutable
  emit for &x in xs                               // Elements, stable read loan represented by value, no index
    emit if x > 0                                 // Compare and Branch.yes
      emit total = total.wrapping_add(x)          // Update.operation.policy
  emit total                                      // native tail result

C# writer
  emit int total = 0
  emit foreach (int x in xs)
    emit if (x > 0)
      emit total = unchecked(total + x)
  emit return total
```

Both writers use sourceUnchanged to check iterator stability. The comparison and addition copy the observed integer. The item needs neither an address nor an escaping loan, so the native binding can hold that integer. Returning a loan of the same element would require keeping its backing. Elements.index alone determines whether this visit also binds an index.

## 2. Two arguments

Take `save(load(a), parse(b))` as the returned expression. Let a and b be read inputs. Both inner calls produce owned values. Only the first has an end hook, which can fail. All three invocations can fail.

| Owner | Answer |
| --- | --- |
| Call save | Target save, receiver and callee null, inputs [loadUse, parseUse], handoff h, invoke s. |
| First use | Expression load(a), MoveValue, ownedPassing, save first, handoff h. The owned result is still the caller's during parse. |
| Second use | Expression parse(b), MoveValue, ownedPassing, save null, handoff h. Both arguments transfer at h. |
| Failed load | PassOn. No first value. |
| Failed parse | EnterCleanup of the argument scope. OrderedStart(0), ends [EndValue(first)] with condition null and fails true. Preserve the parse error on success, replace it on failure, then propagate. |
| Failed save | PassOn. Neither value belongs to the caller. |

```text
Rust writer
  emit let first = load(a)?                       // PassOn
  emit let second = match parse(b)                // EnterCleanup
    emit Ok(v) => v
    emit Err(e) => { end(first)?; return Err(e) } // one selected end
  emit save(first, second)                        // native forwarding of Result

C# writer
  emit var first = Load(a)
  emit Parsed second
  emit try { second = Parse(b); }
  emit catch { End(first); throw; }               // catch covers only parse
  emit return Save(first, second)
```

The hook's failure wins in both fragments. Putting save inside the catch range would end an already transferred value. A supplied save binds first at the observation even on a target that evaluates arguments left to right.

## 3. One file and three uses

```ts
{
    let file = open(path);
    read(file);
    check(file);
    write(file);
}
```

Choose fallible calls and a fallible end, with no outer handler. The first two uses borrow for reading and the third borrows for writing. All rights end at their respective calls. No loan escapes. There is no later use of the file after the end.

| Owner | Answer |
| --- | --- |
| Sequence | Scope F. Children [declaration, read, check, write]. No guard or partial occupancy after open succeeds. |
| Declare | Binding file, initial open(path). Failure before acquisition is PassOn. The successful declaration owns file. |
| Each call | One input with place file, Lend, modes [readPassing, readPassing, mutablePassing] respectively. No selectors, no save, no wait. No handoff of ownership. |
| Three failures | Each enters F at 0 with its own error. No tests on the operation number or acquired prefix. |
| Fallthrough | Enter F at 0 with Normal. On end success continue after the block. On end failure propagate. |
| F | Ordered.ends [EndValue(file)] with condition null and fails true. Entry.start is OrderedStart(0) on all four exits. Failure after any of the three calls replaces its pending error. |

```text
Rust writer
  emit let mut file = open(path)?                 // PassOn
  emit let result = 'work: {
    emit if let Err(e) = read(&file) { break 'work Err(e) }
    emit if let Err(e) = check(&file) { break 'work Err(e) }
    emit write(&mut file)
  emit }
  emit end(file)?                                 // F, one site for all four exits
  emit result?

C# writer
  emit var file = Open(path)
  emit try { Read(file); Check(file); Write(file); }
  emit finally { End(file); }                    // F
```

The failed open lies outside F's live suffix. The Rust label and the C# exception region are native choices. Neither writer compares the three failure paths to discover a common end.

## 4. The lock in retire

Use [broker.ts](../../../../libs/common/src/executor/broker.ts#L292), from the declaration of guard through the store of zero. On entry both outer collections already exist. Name their cleanup entry O. It ends notifications and then pending, including the case where the first end fails. Name the lock scope L. The lock is acquired inside the block. Its release is infallible and observable.

| Owner | Answer |
| --- | --- |
| Declare guard | Call lock with selected receiver broker.book. Failure enters O without ending guard. Success binds guard. |
| Ordinary children | Read guard.value.armed. ShortCircuit with decisive false and right operand error unequal to null. Store keepPair. Branch on ending writes ended only in the true arm. Store armed from keepPair. |
| Store pending | Select the outer destination once. The right side exchanges tickets for an empty collection. Keep the acquired tickets for installation. The local replacement entry ends old pending and installs the new value exactly once even on failure. |
| Store notifications | Select the outer destination once. Construct the empty map before exchanging notifications. Map creation failure enters L with the old notifications still installed. Otherwise use the separate replacement entry for notifications. |
| Both replacement entries | After a successful install continue at the supplied next child if the old end succeeded. If it failed, carry its error through L into O. The first failed end skips the second exchange. |
| Last store | Set budget to zero only on the continuing path. |
| L | OrderedStart(0), ends [EndValue(guard)] with condition null and fails false. Normal goes to the following branch. Failure goes to O. No release on a failed lock. |

Read `out(pendingStore.replace).replacement = P` and `out(notificationsStore.replace).replacement = N`. Both entries have a StepRef start. P and N name different plans. At P read `install = InstallValue(pending, batch, pendingStore.install)`. The first work is EndValue of old pending. Its success leads to Install(P). Its failed departure enters the residual Install(P) with the error, then L, then O. At N substitute notifications, callbacks and notificationsStore.install. Neither plan requires inspecting L's order. The two store entries describe local work even when no scope is crossed. They do not make L a conditional graph. A store's install is the same action on either outcome, with the new value visible to O. The writer emits that action from the selected entry. No target deduces it from an assignment or the name `replace`.

```text
Rust writer
  emit let mut guard = match broker.book.lock() {
    emit Ok(g) => g, Err(e) => break 'outer Err(e)       // O
  emit }
  emit let result = 'locked: {
    visit keepPair, ending branch and armed store
    emit let batch = replace(&mut guard.value.tickets, empty)
    emit let old = end(pending)
    emit pending = batch
    emit if let Err(e) = old { break 'locked Err(e) }    // L
    emit let fresh = match Map::new() {
      emit Ok(m) => m, Err(e) => break 'locked Err(e)    // L
    emit }
    emit let callbacks = replace(&mut guard.value.notifications, fresh)
    emit let old = end(notifications)
    emit notifications = callbacks
    emit if let Err(e) = old { break 'locked Err(e) }    // L
    emit guard.value.budget = 0
    emit Ok(())
  emit }
  emit release(guard)
  emit if let Err(e) = result { break 'outer Err(e) }    // O

C# writer
  emit var guard = broker.Book.Lock()                    // O
  emit try {
    visit keepPair, ending branch and armed store
    emit var batch = Replace(ref guard.Value.Tickets, Empty())
    emit try { End(pending); } finally { pending = batch; }
    emit var fresh = new Map()
    emit var callbacks = Replace(ref guard.Value.Notifications, fresh)
    emit try { End(notifications); } finally { notifications = callbacks; }
    emit guard.Value.Budget = 0
  emit } finally { Release(guard); }                     // L
```

In Rust the enclosing labelled block branches to O. In C# enclosing finalizers implement O. The [complete example](body-examples.md#3-retiring-the-broker) also shows the work outside this fragment. On empty-map failure the trace is unlock, end original notifications, end new pending. On failed old-notifications end it is install callbacks, unlock, end new notifications, end new pending. An error from the last end wins.
