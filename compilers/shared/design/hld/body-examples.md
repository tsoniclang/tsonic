# Examples and output limits

Apply the [typed body contract](bodies.md). The examples show the control and storage a writer should produce. Short names stand for selected types, calls, source locations and runtime functions. The examples are design targets. Measure complete rendered files in the tests.

## 1. Two calls that need bindings

A tree describes the computation. It does not require a single native expression. Each child has an evaluation site, a result use, any interval of responsibility and the possible departures before and after handoff. The writer can introduce native bindings without having to recover any of those facts.

For `save(load(a), parse(b))` take an owned result from `load` with a fallible end. The parent is a call with two ordered inputs and a distinct handoff. The first use owns a completed value while the second child runs. The following are the checked paths.

| Event | Live duty and successor |
| --- | --- |
| `load` fails | No result. Do not run `parse` or `save`. Follow the first child's failed departure. |
| `parse` fails | Transfer to the caller's end of the first value. Propagate the parsing error if the end succeeds and the end error if it fails. |
| Both succeed | Transfer both at the selected call boundary. Neither is still owned by the caller there. |
| `save` fails | Follow the call's failed departure. Neither argument gets a second end in the caller. |

For a direct result in Rust one possible spelling is

```rust
let first = load(a)?;
let second = match parse(b) {
    Ok(value) => value,
    Err(error) => {
        try_release(first)?;
        return Err(error);
    }
};
save(first, second)
```

With several failing children before the same handoff, group their evaluation in a block and end the acquired prefix in the one cleanup. In a collecting runtime the end is equally necessary. Keeping an object reachable cannot execute its hook.

For `f(xs[next()], await step())` the first child owns the receiver evaluation, single index evaluation, check and selected access. Any failure there precedes the start of `step`. The second child owns the start and the wait. The handoff belongs to `f`.

* For a copied integer, materialize the observed integer before starting `step`. Keep it across a pause. Never perform a second read after resumption. A successful check alone does not preserve an observed value.
* For a loan admitted across this wait, preserve the selected owner, supporting loans, selectors and access interval. Keep a stable native loan when possible. If the selected backing is stable and the proof allows reconstruction, save the backing and checked selector and reborrow at use. Do not store an invalidatable address or rerun a bound check with a new fault site. Where the carrier cannot express that loan, solve the representation of the owner. This grants no new source restriction.
* On a failed start, failed wait or close the parent still owns the acquired prefix. Take that exact departure and release the supports at their last use. On immediate delivery obey any required scheduling turn. On resumption continue with the result, then hand off once.

## 2. A loop

The fixed input contains an Account with a checked positive deposit and a balance, `sum` over positive signed 32-bit elements, `longest` retaining the first name or a later exact match for `"bcd"`, and a caller. The name of the last function does not authorize a length comparison. Preserve its short circuit, string ownership and nullable result.

In `sum` the root declares `total`, traverses `xs` and returns `total`. The traversal has a single source, an element request, item binding `x`, conditional child, normal exhaustion and no observable close. The comparison reads the copied item. The update has wrapping signed arithmetic. No use requests the index. Rust can borrow the container and copy each item. C# can read each by value.

```rust
pub fn sum(xs: &Vec<i32>) -> i32 {
    let mut total = 0i32;
    for &x in xs {
        if x > 0 {
            total = total.wrapping_add(x);
        }
    }
    total
}
```

```csharp
static int Sum(ReadOnlySpan<int> xs)
{
    int total = 0;
    foreach (int x in xs)
    {
        if (x > 0)
            total = unchecked(total + x);
    }
    return total;
}
```

JavaScript can use `for (const x of xs)` for an ordinary unmodified dense array when the iterator and close have the required behavior. Apply the selected 32-bit wrap to the addition. Mojo can use direct iteration and a native sized accumulator with the specified overflow behavior. A custom cursor still makes its own selected calls.

## 3. Retiring the broker

Use [retire](../../../../libs/common/src/executor/broker.ts) as written. Short names such as `s324` denote distinct original sites. `at` performs the original checked element selection. `fresh` creates a new failure with the copied message and that site's identity. It never clones the original failure. The executor argument belongs to callback invocation. Use one lexical region per owner. This example spells out the infallible guard end.

```rust
fn retire(broker: &Broker, error: Option<Failure>, ending: bool, exec: &Executor)
    -> Result<(), Failure>
{
    let mut pending = Vec::new();
    let mut outcome = 'tickets: {
        let mut notifications = match Map::new() {
            Ok(map) => map,
            Err(e) => break 'tickets Err(e),
        };
        let mut result = 'work: {
            let mut guard = match broker.book.lock() {
                Ok(g) => g,
                Err(e) => break 'work Err(e),
            };
            let changed = 'locked: {
                let book = guard.value_mut();
                let keep_pair = book.armed && error.is_some();
                if ending {
                    book.ended = true;
                }
                book.armed = keep_pair;
                let batch = std::mem::replace(&mut book.tickets, Vec::new());
                let old = try_release(pending);
                pending = batch;
                if let Err(e) = old {
                    break 'locked Err(e);
                }
                let empty = match Map::new() {
                    Ok(map) => map,
                    Err(e) => break 'locked Err(e),
                };
                let callbacks = std::mem::replace(&mut book.notifications, empty);
                let old = try_release(notifications);
                notifications = callbacks;
                if let Err(e) = old {
                    break 'locked Err(e);
                }
                book.budget = 0;
                Ok(keep_pair)
            };
            release(guard);
            let keep_pair = match changed {
                Ok(keep) => keep,
                Err(e) => break 'work Err(e),
            };
            (|| -> Result<(), Failure> {
                if ending && broker.posts.retire(true)?.unwrap_or(false) {
                    ring(&broker.driver);
                }
                let prior = match broker.retire(keep_pair) {
                    Err(secondary) if error.is_none() => Err(secondary),
                    _ => Ok(()),
                };
                let message = match &error {
                    Some(e) => e.message(),
                    None => String::from("Executor ended"),
                };
                let mut cursor = notifications.iterate();
                while let Some(entry) = cursor.next()? {
                    (entry.value)(Some(fresh(&message, s320)), exec)?;
                }
                if !pending.is_empty() {
                    match error {
                        None => (at(&pending, 0, s324)?.resume)(Some(fresh(&message, e324)), exec)?,
                        Some(e) => (at(&pending, 0, s326)?.resume)(Some(e), exec)?,
                    }
                    let mut i = 1u32;
                    while i < count(pending.len()) {
                        (at(&pending, i, s329)?.resume)(Some(fresh(&message, e329)), exec)?;
                        i = i.wrapping_add(1);
                    }
                }
                prior
            })()
        };
        if let Err(e) = try_release(notifications) {
            result = Err(e);
        }
        result
    };
    if let Err(e) = try_release(pending) {
        outcome = Err(e);
    }
    outcome
}
```

Here the local Rust result boundary can borrow both collections, take the error and finish before the collections end. There is no escaping closure or heap allocation for control. The check on the first ticket precedes the construction or transfer of its input. When the cursor or a callback fails, it replaces the pending outcome and exits the finalizer. Each enclosing end still runs. The two replacements are separate duties from the two scope ends.

C# can use nested `finally` blocks here. The only transfers out of these finalizers are normal completion and exceptions. A source finalizer that returns or jumps across the boundary needs explicit pending control. The end calls below consume the former owners. A failed end cannot skip an installation.

```csharp
static void Retire(Broker broker, Fault? error, bool ending, Executor exec)
{
    var pending = Tickets.Empty();
    try
    {
        var notifications = new Map<ulong, Resume>();
        try
        {
            bool keepPair;
            var guard = broker.Book.Lock();
            try
            {
                ref var book = ref guard.Value;
                keepPair = book.Armed && error is not null;
                if (ending)
                    book.Ended = true;
                book.Armed = keepPair;
                var batch = Replace(ref book.Tickets, Tickets.Empty());
                try { End(pending); }
                finally { pending = batch; }
                var callbacks = Replace(ref book.Notifications, new Map<ulong, Resume>());
                try { End(notifications); }
                finally { notifications = callbacks; }
                book.Budget = 0;
            }
            finally
            {
                End(guard);
            }
            if (ending && (broker.Posts.Retire(true) ?? false))
                Ring(broker.Driver);
            try
            {
                broker.Retire(keepPair);
            }
            catch (Fault)
            {
                if (error is null)
                    throw;
            }
            finally
            {
                var message = error is null ? "Executor ended" : error.Message;
                var cursor = notifications.Iterate();
                while (cursor.Next() is { } entry)
                    entry.Value(Fresh(message, s320), exec);
                if (pending.Length > 0)
                {
                    if (error is null)
                        At(pending, 0, s324).Resume(Fresh(message, e324), exec);
                    else
                        At(pending, 0, s326).Resume(Take(ref error), exec);
                    for (uint i = 1; i < pending.Length; i = unchecked(i + 1))
                        At(pending, i, s329).Resume(Fresh(message, e329), exec);
                }
            }
        }
        finally
        {
            End(notifications);
        }
    }
    finally
    {
        End(pending);
    }
}
```

Check both outputs against an independent trace. Failed initial map allocation ends only the list. A failed replacement still installs its successor under the lock. Unlock precedes ringing or invoking callbacks. Failed post retirement skips the protected call and its finalizer. A failure of the protected call escapes only when the original error was absent and no later failure replaces it. Only the first pending ticket can receive the original error. A failure delivering a notification skips later deliveries. End notifications before tickets on every applicable path. If both ends fail the ticket end wins.

## 4. Size tests

Keep two inputs in the [shared comparison cases](../../../../tests/programs/comparisons). One is the 44-line Account, sum, longest and main source described above. Deposit the sum of `[1, -2, 3]`, check balance 4 and check `longest(["a", "bcd", "ef"])` gives `"bcd"`. The other uses the installed broker source, with the channel queue application and an explicit root for `shutdown` so that `retire` is measured even when the normal platform entry does not select it. Keep all other exported broker entries as library roots for the module measurement. Select with the ordinary target libraries and contracts. Never add an unreachable body to the numerator or silently skip an unsupported fixture.

The following are proposed maximum ratios, pending measurements of the first implementation. Apply each column independently. Include separate limits for small functions so they cannot hide in a large module.

| Writer | Account file | sum | longest | broker module | retire |
| --- | ---: | ---: | ---: | ---: | ---: |
| JavaScript | 2 | 2 | 2 | 3 | 3 |
| C# | 3 | 2 | 3 | 4 | 3 |
| Rust | 3 | 2 | 3 | 4 | 3 |
| Mojo | 3 | 2 | 3 | 4 | 4 |

* Record physical lines, nonblank lines and UTF-8 bytes with LF endings before bundling, minimization or native compilation. Charge the greater of physical output lines and total output bytes divided by 100 rounded up. Divide by the fixed source span in physical lines, including the declaration. Compare integers before rounding the reported ratio. The 42-line `retire` has a Rust limit of 126. A changed fixture requires review of the denominator and behavior together.
* Attribute all generated text by definition, including every specialization, adapter, local helper, frame, closure, cleanup and method emitted in another file. Charge synthetic work to its requesting owner. Count each shared definition once in the module and application totals. A helper used solely to implement a measured function belongs to that function. Track an unassigned header or shared support section separately and include it in its module. Reconcile against the physical files. A missing expected declaration or attribution fails the test.
* Record the complete application separately over the union of all reached source spans, counting one template once and all emitted copies. Report the entry file's lines as another number. Runtime files supplied unchanged by the installation are outside generated output. Report their bytes separately. Do not charge a library's implementation to the number of lines in its caller.
* Vary the number of failing calls in one scope with two fixed owners. The number of end sites stays constant. Add a prefix, a conditional order and a failing finalizer in separate variations. Require correct traces, no blank placeholders, no hidden statement packing and no repeated verification scaffolding regardless of size. A limit failure identifies the declaration, target, input, measurements and largest generated contributors. It cannot alter the program or suppress a necessary check.
