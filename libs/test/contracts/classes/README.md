# Common library contracts

Use the entries of cases.json individually. A use program and its
independent counterpart must complete successfully. A refusal must fail
for its stated reason. Resolve independent files with language defaults
only. Their small examples isolate the protocol or storage rule. A
stack-backed claim example checks clone, retirement and failed upgrade.
It does not provide a general allocator. A single-cell channel, a
predicate reborrow or a local job checks the ownership rule without
requiring a second thread scheduler.

For a container, observe replacement, removal and reverse cleanup through
nonthrowing release hooks. A failed input expression leaves the old value
installed. An error leaving the body still runs each pending release.
A hook that lets an error escape belongs in the rejection cases.

For each pair, call sample with 32 and retain the result 528. Use Sample
in C#. Warm the two bodies and alternate them within the same target.
The files give the work for a harness. No times have been measured.

Measure the four entries in allocations.json in a separate pass with the
target allocation counter. Count allocation events, including reallocations.
Reset after warmup. Read the counter at return, consume the result, then
release it. For Mojo use unsafe_free on the local owner and release_mutex
on the mutex after reading it. Rust and Mojo use snake case. C# uses
Pascal case. A target with no event count must report it unavailable.
A byte count or a difference in live heap size cannot give this number.

| Per call | Explicit storage in common source | Measured count |
| --- | --- | --- |
| Rc or Arc of uint32 | One allocation for both counts and the payload | Unmeasured |
| Mutex of uint32 | One allocation for lock identity. Data lives inline. The target can allocate a native lock separately. | Unmeasured |
| Map of 1000 distinct integers with reserve | One nonempty row block, one link array and one head array on portable targets. JS uses an engine Map in place of heads. | Unmeasured |

The totals can differ from these source requests. Count a zero-capacity
block only when the allocator actually receives a request. Count engine
allocations in both versions or label the result incomplete.

## Limits of the comparisons

JavaScript and C# weak handles keep a live target through the sample.
They measure no deterministic final release. The Mojo counter sample
isolates the transitions. The Rust map and set samples exercise integer
lookups without iteration. JavaScript checks reentry on a single thread.
Monitor.Pulse includes taking a monitor. The Rust and Mojo channel and
task bodies use a local exchange or wake primitive. They omit the full
executor. The Mojo slot reads a thread key. Timer waits include scheduler
delay. The descriptor samples measure access to a live stdout and do not
exercise registration retirement. These are operation comparisons only.
