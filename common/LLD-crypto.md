# Digests, key derivation and random bytes

## 1. Public operations

The v1 `node:crypto` entries are `randomBytes`, `randomFill`, `randomFillSync`,
`randomInt`, `randomUUID`, `timingSafeEqual`, `createHash`, `hash`,
`getHashes`, `createHmac`, `hkdfSync` and `pbkdf2Sync`.
Keep the existing input widths, byte loans and owned results. Web
`js:crypto` exposes `getRandomValues`, `randomUUID` and `subtle.digest`.
Only the last is a SubtleCrypto operation. Exclude key objects,
key pairs, ciphers, signatures, key agreement, scrypt and other
SubtleCrypto operations, including their private handles and rules.
Unknown names fail at the public boundary before a host operation.

Use the same canonical list on all targets, in this order. The
second column counts output bytes and the third counts block bytes.

| Name | Result | Block |
| --- | ---: | ---: |
| md5 | 16 | 64 |
| sha1 | 20 | 64 |
| sha256 | 32 | 64 |
| sha384 | 48 | 128 |
| sha512 | 64 | 128 |

Match Node names without regard to ASCII case and accept the hyphen
after SHA. Web accepts only SHA-1, SHA-256, SHA-384 and SHA-512, with
case ignored. Use MD5 and SHA-1 only where compatibility requires
them. Never choose a substitute digest. A one-shot Node hash returns
lowercase hex. Use the common buffer encoders for text updates and
encoded results. Web digest owns its bytes until its task returns.

## 2. Hash state

`common:hash/engine` supplies `Engine`. Construct it with a canonical
name. `update(data: Slice<uint8>)` consumes the bytes in order and
retains no loan. `copy()` owns independent state. `digest()` returns
fresh bytes from a snapshot. Node uses its host engine. C#, Rust
and Mojo compile the same ets engine. Mojo may use the existing Rust
service for a missing or measurably slower operation. Select once
for the target. Propagate errors from the selected operation. Do not
add native source.

In ets retain the chaining words, total byte count and fewer than
one block of pending bytes. Check the count before updating, including
split writes. A 64-byte block takes an unsigned 64-bit bit count and
a 128-byte block takes a 128-bit bit count. Count bytes in uint64.
When finalizing, append 0x80 then zero bytes then the bit count.
Use a second block when the first cannot fit this suffix. Keep
storage bounded independently of the input length.

* Follow [RFC 1321 §3](https://www.rfc-editor.org/rfc/rfc1321#section-3)
  for MD5. Read words, length and result little-endian.
* Follow [FIPS 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) for SHA.
  Use big-endian words, lengths and results. Keep the sixteen-word
  circular schedule. Use 32-bit words for SHA-1 and SHA-256,
  64-bit words for SHA-384 and SHA-512. For SHA-384 use
  its own initial words and take six words.
* Use unsigned wrapping addition, logical shifts and rotations.
  Round control and table indices depend only on the public algorithm,
  block length and round number. No branch or lookup depends on a
  message word or a key byte.
* The fixed 32-byte SHA-256 interface in [part one](LLD.md#first-calculation)
  delegates to this engine. WebSocket and fetch use this same owner.

## 3. Keyed operations

In `common:hash` implement each construction once over Engine.
A Node update returns a wrapper for the same mutable state. A public
digest ends it once for all aliases. Only `Hash.copy` makes an
independent context, before finalization. Keep the public state
separate from the private snapshot operation.

For [HMAC](https://www.rfc-editor.org/rfc/rfc2104#section-2), hash a
key longer than one block first. Pad to exactly one block with zeros.
Initialize two states using XOR with 0x36 and 0x5c. Finish the outer
state with the complete inner digest. Copies of the prepared state
allow repeated calculations without retaining a key loan.

For [HKDF](https://www.rfc-editor.org/rfc/rfc5869#section-2) extract
with the salt as key. Empty salt is equivalent to a key of zeros
as long as the digest. Expand by feeding the preceding block, info
and a counter byte starting at one. Limit info to 1024 bytes and
output to 255 digest lengths. Allow zero output. Check lengths first.

For [PBKDF2](https://www.rfc-editor.org/rfc/rfc8018#section-5.2)
require a positive iteration count. Use the password as HMAC key.
Feed salt and the big-endian 32-bit block number starting at one.
XOR the first result and each subsequent HMAC of the preceding
result. Take only the requested bytes of the last block for both
derivations. Preserve embedded zero bytes. Bound Node counts and
derived lengths by the signed 32-bit maximum before allocation.

## 4. Comparison and randomness

Reject unequal lengths before comparison. Delegate to Node's
`timingSafeEqual` and .NET's `CryptographicOperations.FixedTimeEquals`.
Rust and Mojo share one ets traversal. For every index XOR the two
bytes and OR the result into an accumulator. Pass the accumulator
through the target's optimization barrier before testing it once,
after the last byte. Inspect the generated source and the optimized
machine code for full traversal. Neither the barrier nor inspection
of one build guarantees constant time across machines or compilers.

Use `common:random.fillRandom` for native targets and the Node
system random source for JavaScript. No pseudo-random fallback.
Fill a borrowed slice in place. The asynchronous form owns its input
and returns it. Reject Web requests over 65536 bytes. Generate a
uniform integer on [min, max) by rejecting the incomplete high range
of a 32-bit draw before taking the remainder. Reject an empty interval.
Set version 4 and the RFC variant in 16 fresh bytes before writing
a lower-case 8-4-4-4-12 UUID.

## 5. Checks

Run the same byte vectors through the ordinary checked program.
Use the NIST [SHA](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/secure-hashing)
and [HMAC](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/message-authentication)
files, RFC 1321 appendix A, RFC 5869 appendix A, RFC 6070 and
RFC 7914 §11. Include empty and multi-block messages, split writes,
copy independence, padding boundaries, long keys, embedded zeros,
multiple derived blocks and invalid lengths. Check the public
surfaces, omitted operations, finalization and the random output
shape separately. Never use a source of random bytes as a test oracle.

## 6. Selecting the engine

Use the common `engine.ts` on C#, Rust and Mojo. The state owns its
fields and can cross threads under the shared class rules. A .NET
IncrementalHash handle has aliases without such a guarantee. Keep
that handle out of the state. Keep the public form and thread checks
unchanged. Only `engine.js.ts` re-exports `Engine` from `platform:hash`.
Keep incremental hash and keyed prefixes in common code on C#.
For complete inputs select `digest.csharp.ts`, `mac.csharp.ts` and
`derive.csharp.ts`. Call HashData on the selected digest or HMAC.
Re-export the reusable Mac from keyed.ts. Use HKDF.DeriveKey
and Rfc2898DeriveBytes.Pbkdf2 for their supported algorithms and
the common derivation for MD5 where unsupported. For a zero-byte input
key use common HKDF because .NET 11 HKDF.DeriveKey can reject a default
empty span on Linux. Apply the common
range checks before conversion, including for zero-length results.
Return empty output directly for a valid length of zero. Span inputs
live only for the call. Convert returned arrays to fresh lists.
No CLR state crosses a call, a snapshot or a thread.
Exercise state copy, chunked updates and finalization with the same
byte vectors through each selection.

Measure the C# one-shot digest against SHA256.HashData on one
64,000,000-byte input in the same Release program. Prepare the bytes
before timing and compare the digests afterwards. A measured cost
alone cannot justify weaker transfer rules.

### C# incremental state after the shared capability revision

Until trusted thread claims are available keep the common engine above.
With that revision select an Engine of the same effective public
capabilities and signatures. Its private Mutex<State> owns the only
reference to each mutable .NET IncrementalHash. Only the private class
State implements Unsafe<Sendable>. A fresh instance or a clone transfers
once into its own mutex. The reference never leaves State. Neither State
nor the host class claims concurrent access. The ordinary checker must
derive the Engine guarantees. See [platform §15](../platform-csharp/LLD.md#15-platform-hash).

Serialize update, copy and digest under one scoped lock per operation.
Append exactly the input window before unlocking. Clone the live prefix
for copy and use GetCurrentHash for a non-consuming digest. Return fresh
bytes. Keep the algorithm, length checks, errors and independent prefixes
of §2. Release the lock on all exits. Dispose each handle once at State
drop, including abandoned clones. Keep the common keyed wrapper and
one-shot selection separate. Verify split writes, snapshots followed by
more input, independent clones, failures and transfer to a worker.

## 7. Comparison boundary and demand evidence

After the public length check, `compare.ts` calls `equal` from `./equal`.
The files `equal.csharp.ts` and `equal.js.ts` each re-export only
`equal` from `platform:hash`. Select comparison independently of hash
state. Rust and Mojo use `equal.ts`, which passes the accumulated uint32
to `platform:hash.keep` and compares the returned identity with zero.
The barrier cannot throw, retain inputs or change thread.

Check the exact approved re-export paths and names in the architecture
test. For a contract reached through re-export require a matching
import of the local source, a real call at that binding, and the same
re-export to the named platform module in every specified target.
An unused import or re-export alone never establishes demand.
Node obtains random bytes directly from its owner in each JavaScript
provider. Other targets call the existing common system byte source.

### 7.1. Mojo comparison evidence

On Linux x86-64 with Mojo 1.3.0 (421b1046) and `-O3`, call
`timingSafeEqual` with the bytes of two command line arguments.
In the optimized entry point the loop reads both bytes, applies XOR,
increments the index, and ORs the difference into the accumulator.
Its only branch compares the index with the length. The code stores
the accumulator for `keep` and tests it for zero after that loop.
Equal inputs succeed. Changing either the first or the last byte
returns false. Different lengths raise the length error before the
loop. These observations apply to this build only. There is no
constant-time guarantee.

## 8. Public providers

Keep one Node interface and one Web interface across the four targets.
The Node and Web provider pages specify the exports and installed
cases. Remove obsolete declarations, native files, manifest entries,
tests and exceptions for the earlier surface. Check direct platform
imports under both crypto trees exactly as in any other native
provider. A call to a host builtin in a JavaScript provider uses
that package's ordinary Node declarations.

Both native providers use the same UUID function in
`common:hash/random`. Fill 16 bytes through `common:random`, set the
version and variant as in §4 and format using the common buffer hex
encoder. Keep the Node bounded integer operation in its private
provider. The JavaScript providers import Node random operations
directly. Transfer only the requested byte range. Check its length
before writing back any borrowed bytes. An error has no fallback.

Compile an installed client of each of `node:crypto`, `js:crypto`
and `js:globals` against each native target. Check all three paths
with the same source on JavaScript. Collect failures by target and
program. The results do not imply timing guarantees.

## 9. Complete messages

Core decision A-2493 applies to digest, HMAC over one complete message,
HKDF and PBKDF2. Keep Engine and the reusable Mac common. Put Mac in
hash/keyed.ts. Re-export it from hash/mac.ts and its target forms.
The separate mac(name, key, data) computes one tag. Use it for the
extract step in the portable HKDF. Expansion can reuse prepared state.
The other portable operations remain available without a host library.

Use hash/limits.ts for both derivations. Check the HKDF info limit
before the digest size and output limit. For PBKDF2 check the iteration
and output limits before the digest name. Validate even for an empty
result. Accept exactly the five canonical names of §1 at this boundary.
An invalid name fails with ERR_CRYPTO_INVALID_DIGEST. Return a fresh
empty list for zero output after validation.

Select digest, mac and derive with the js and csharp target suffixes.
Keep all signatures, error checks, thread properties and slice ranges.
Each call may use a hash or keyed hash object only within that call.
Return owned bytes. No platform operation retains the key or message.
Record each selected file in the target inventory with the core
decision, measurement and common vectors. Record platform calls with
their exact typed inputs and the consuming production call.

Run the same fixed vectors through digest and incremental updates,
complete mac and reusable Mac, and both derivations. Include nonzero
slice offsets, empty output and invalid lengths and names. Compare a
64,000,000-byte SHA-256 message on each selected target with its own
common Engine. Prepare the bytes before the measured calls. Reject
any difference in results.

### Portable derivation entry

Put the portable hkdf and pbkdf2 functions in hash/rounds.ts. The
common derive.ts declares both functions and calls rounds. Each target
provides functions with the same public signatures. A re-export would
require the same underlying declarations under LINK08. A target can call
rounds for a public algorithm missing on that platform. For example,
the CLR implementation uses rounds for MD5. It must never retry a
failed platform call. The CLR imports its static operations directly.
Only JavaScript requires the four complete-message platform:hash
entries. Keep both sets of three target files in the approval list.
