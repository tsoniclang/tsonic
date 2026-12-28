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

`src/threads.ts` and its rules provide the dedicated handle, start and
join declared in the [shared contract](../common/LLD-tasks.md#writer-contract).
Applications use [`common:threads`](../common/README.md#running-work-on-another-thread). JavaScript accepts the declarations. The writer refuses a reachable spawn, join or pooled handoff at selection.
