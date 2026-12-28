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

`src/threads.ts` provides the dedicated handle, start and
join declared in the [shared contract](../common/LLD-tasks.md#writer-contract).
Applications use [`common:threads`](../common/README.md#running-work-on-another-thread). JavaScript accepts the declarations. The writer refuses a reachable spawn, join or pooled handoff at selection.

### Scoped jobs and conditions

Use the bounded input contracts of shared part 14 section 4 and the
execution rules of part 9 sections 6 and 7. The public library imports
the following declarations from `platform:threads`. Use ordinary native
module and export bindings. The JavaScript provider surface is
`@tsonic/javascript/threads`. Use `binds` on each native
declaration to name an explicit import from `./native/threads.js`.
Keep the native source in its own folder to avoid colliding with
`threads.ts` under shared part 13 rule N1. Resolve members by their
checked declaring type. The writer checks parameter bounds.

| Declaration | Contract |
| --- | --- |
| `scope` | Invoke the body once with a fresh loan of Group. Keep no reference. |
| `Group.spawn` | Transfer an owned job into that receiver's region. The target refuses this handoff. |
| `condition<T>` | Read the mutex without retention and return a distinct owner. |
| `Condition<T>.wait` | Require exclusive use of the live guard. The target refuses this wait. |
| `Condition<T>.signal`, `signalAll` | Read the condition without retention and return void. |

Group has no constructor or copy right. Condition grants Sendable and
Shareable independently of T because it has no access to the payload.
The runtime executes the body synchronously. Selection refuses a reached
launch or wait before emission. No accepted program registers a waiter.
Both notifications therefore complete without changing the mutex.
Exercise these operations through common:threads in JavaScript LLD 05
section 10.
