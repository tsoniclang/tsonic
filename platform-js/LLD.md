# JavaScript platform operations

## Hash state

The common engine owns the streaming digest state. A Node Hash cannot
fulfil the common thread contract. This package exports no state,
constructor or copy operation. Ship the declarations in node-types
for the comparison and complete messages with the source.
Test the platform comparison in `test/hash.ts` and the state in
`test/contracts/common/hash.ts` of the libraries checkout.

## GPU discovery

The JavaScript target has no device execution backend. Report zero devices.

## Equal-length byte comparison

Common checks the public length condition. For equal lengths,
`platform:hash.equal(a, b)` passes the two selected ranges through
the ordinary reader to Node's timingSafeEqual. The copies contain
exactly the bytes of the two slices. Preserve the host comparison
and propagate errors. Do not examine a prefix or compare bytes
again in Tsonic. Verify empty and guarded ranges and changes at
both ends. Inspect the emitted call. No random source belongs here.

## Complete messages

Follow common/LLD-crypto.md §9. The three js target files validate
the name or limits before calling platform:hash. Keep the public Mac
export bound to the common keyed class. In digest and mac use
createHash and createHmac respectively. Update with the selected slice
and finish within one call. No handle crosses an executor boundary.

Use hkdfSync and pbkdf2Sync for positive output lengths. Convert the
ArrayBuffer from hkdfSync to a Buffer view through Buffer.from.
Describe the buffer as an opaque result in node-types/crypto.d.ts
and name that same type in node-types/buffer.d.ts. PBKDF2 already
returns bytes. Node receives exact integer counts. Zero length returns
a fresh empty list without invoking either host function. Preserve
the comparison operation separately. Measure SHA-256 over the same
64,000,000 input bytes with common Engine and selected digest. Include
the slice conversion and compare the outputs outside the measured calls.

## Thread operations

The attributed declarations in `src/threads.ts` provide the dedicated handle, start and
join declared in the [shared contract](../common/LLD-tasks.md#writer-contract).
Applications use [`common:threads`](../common/README.md#running-work-on-another-thread). JavaScript accepts the declarations. The writer refuses a reachable spawn, join or pooled handoff at selection.

## Scoped work, conditions and storage

Publish the Group, scope, Condition and condition declarations in
platform:threads. Use the bounded input contracts in shared part 14 §4.
Use ordinary
native module and export bindings. The scope body has a fresh region.
Group.spawn takes an owned job in its receiver region. Retain every
borrow through join and refuse a reached launch without a worker ABI.
The condition factory binds the mutex identity. Only wait receives
the exclusive guard. It cannot carry a surviving payload loan. Signal
operations notify only current waiters. No raw unlock is public.

Follow [the common slot and channel contract](../common/LLD-channels.md).
Expose process, thread and executor constants with the three slot
overloads in platform:loop. Bind process.slot, thread.slot and loop.slot
by checked role. Never equate an isolate with the whole process. Refuse
an unavailable lifetime, scoped parallel start or blocking wait only at
a reached use. A single executor uses local task completion for channel
notifications. The async path must not reach a blocking call.

## Machine boundary

Keep each native implementation in src/native, with a named relative
import and explicit binding in its ets header. Use the provider's real
export spelling. The package checks resolve those imports from source
and reject a native file outside that directory or without a header.
Keep the signed path, line count, digest and review decision for every
approved file. A move preserves the signed bytes. A new file remains
unapproved until both reviewers have read and recorded it.

The target binds the headers in this package to the same-named JavaScript
files. An allocation keeps a header and a payload. Aliases retain the
same identity. Take clears the payload once. Release then returns the
header once. Neither operation invokes user code. KeyIndex stores only
the association between the checked key and the numeric slot. The
common ordered table owns iteration and cleanup. A sequentially
consistent operation on a shared word supplies each requested fence.

The text boundary uses UTF-16 offsets. Interior surrogates have no scalar.
Slicing receives checked half-open ranges. A dynamic pattern owns two
engines, without indices for boolean tests and with indices for spans.
Use a FIFO of at most 256 spelling and flag pairs on the literal path.
The search takes a boundary, resets lastIndex on both exits and returns
a flat snapshot. Execute no callback while an engine is in use.

Read fault facts at delivery from a retained native cause or an existing
detail. Preserve the raw code and classify it using the numeric table
in common/LLD-text-and-graphs.md. A message is never a classifier.
Keep the single delivery flag on the original report. Host handles
retain their underlying identity on explicit clone.
