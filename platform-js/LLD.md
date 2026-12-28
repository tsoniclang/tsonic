# JavaScript platform operations

## Hash state

The common engine owns the streaming digest state. A Node Hash cannot
fulfil the common thread contract. This package has no hash state,
constructor or copy operation. Keep only `timingSafeEqual` in
`node-types/crypto.d.ts` and ship the declaration with the source.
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
