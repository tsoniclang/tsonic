# JavaScript platform operations

## Hash engine

The shared owner selects a canonical algorithm and supplies its name to
`platform:hash.Engine`. The supported names are md5, sha1, sha224, sha256,
sha384 and sha512. Import createHash directly from the Node module
`crypto`. Include only that factory and the three required Hash methods
in `node-types/crypto.d.ts`. Ship the declaration with the source.
Use the ordinary JavaScript reader, including failure and reentry.

Each engine privately holds one host hash. The public constructor starts
a new hash. A private constructor takes an independent hash from copy.
Only update needs a mutable engine. Send exactly the selected byte range.
The reader copies that range. Ignore the host's chaining result.
Copy duplicates the accumulated prefix once. Digest finalizes a copy
and returns owned bytes. It leaves the source open for further updates
and repeated reads. Propagate host errors. No retained inputs, key
policy or hash implementation belongs here. No dependency on common.

Check all six outputs for abc, a guarded subrange, an empty update,
two independent suffixes, repeated digests, and update after digest.
Check that a rejected algorithm reports failure. Exercise the package
as installed with its declaration.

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
