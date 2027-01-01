# Digests, key derivation and random bytes

## 1. Public operations

The v1 `node:crypto` entries are `randomBytes`, `randomFill`, `randomFillSync`,
`randomInt`, `randomUUID`, `timingSafeEqual`, `createHash`, `hash`,
`getHashes`, `createHmac`, `hkdfSync` and `pbkdf2Sync`.
Keep the existing input widths, byte loans and owned results. Web
`js:crypto` exposes `subtle.digest`. Exclude key objects,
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

The hash state retains the algorithm name. Its constructor takes an owned
string. A caller that also keeps the name supplies an independent value.

`common:hash/engine` supplies `Engine`. Construct it with a canonical
name. `update(data: Slice<uint8>)` consumes the bytes in order and
retains no loan. `copy()` owns independent state. `digest()` returns
fresh bytes from a snapshot. JavaScript, Rust and Mojo compile the
portable engine. C# selects the managed provider of §6. Mojo may use the existing Rust
service for a missing or measurably slower operation. Select once
for the target. Propagate errors from the selected operation. Do not
add native source.

In the portable engine retain the chaining words, total byte count and fewer than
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

The portable implementations in `common:hash` use Engine.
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

Use `engine.ts` for the portable implementation and `engine.csharp.ts`
for .NET. Both must export the same Engine with the same effective
thread capabilities. JavaScript retains the portable state because its
native handle lacks the required worker transfer semantics. Keep the
comparison in §7 and complete messages in §9 independent of this choice.
For a zero-byte input key use common HKDF because .NET 11
HKDF.DeriveKey can reject a default empty span on Linux.

### JavaScript incremental state

Use the transferable common state. On Node 26.13.1 a worker receiving
a posted Hash cannot call update, copy or digest on it. A transfer list
containing the handle raises DataCloneError. A mutex can serialize access
but cannot transport the handle. An input log for replay would grow with
the message. Node supplies the complete-message operations in §9.

Within each update fill any existing tail first. Pass all following
whole blocks as one borrowed range, beginning exactly after that tail.
Choose the compression function once for that range using the algorithm,
including when the range length is a multiple of both block widths.
Allocate the schedule and constant tables once per range. Overwrite
all schedule positions before reusing them. Read words by byte offset
from the same borrowed range. Carry forward the chaining state between
blocks. Save only the final partial block. A drained tail or padding
block takes the same path. No scratch storage belongs to the snapshot.

Compare each algorithm on 64 updates of a guarded 1,000,000-byte window.
Include construction and the final digest of a snapshot on both paths.
Prepare data and compare results outside the interval. In a Node worker,
continue a posted common state after an incomplete block and compare
the result with the same prefix and suffix on the original thread.
Exercise independent copies, repeated digest and updates after digest
with the common vectors.

### JavaScript SHA-384 and SHA-512 compression

Keep the common Engine, initial values, round constants and finalization.
Select only `hash/wide.js.ts` on this target for the internal
operation `largeBlocks(state: mut<uint64[8]>, bytes: Slice<uint8>, constants: Slice<uint64>): void`.
The portable implementation shares the generic compressor with SHA-256.
JavaScript uses Tsonic alone. There is no platform call or additional
state on a stream.

At the start of a complete range, split the state and constants into
high and low unsigned 32-bit halves. Read each input word directly from
two big-endian halves. Reuse the sixteen paired schedule entries across
all blocks. Rotate through the other half, swapping operands for
rotations over 32. For sums of several words, sum the low halves in
two 16-bit columns, passing the carry to the next column. At most five
terms fit in each sum with room for the incoming carry. For two words,
derive the carry from the operands and wrapped result with bit operations.
Use wrapping addition in the high half. Keep round control independent
of input bytes. Rejoin the eight words once at the end of the range.

Core decision A-2505 covers this selection. In one run of the section 6 workload
on Linux x64, Ryzen 9 5900X, Node 26.13.1, V8 14.6.202.34-node.40 and
OpenSSL 3.5.9, the portable range implementation at 60cfef0 took the
following times in milliseconds. SHA-384 and SHA-512 both exceeded three
times the slowest 32-bit case (SHA-256). Compare digests and the worker
continuations again after selection.

| Algorithm | Common | Node |
| --- | ---: | ---: |
| MD5 | 530.396 | 67.928 |
| SHA-1 | 746.265 | 27.464 |
| SHA-256 | 2435.866 | 29.251 |
| SHA-384 | 24199.092 | 66.784 |
| SHA-512 | 23789.480 | 65.552 |

With paired halves at bcb59bb on the same machine, all five outputs
and all five worker continuations matched. These are single-run times
in milliseconds. They include one final hexadecimal conversion.

| Algorithm | Selected | Node | Selected / Node |
| --- | ---: | ---: | ---: |
| MD5 | 559.325 | 65.261 | 8.57 |
| SHA-1 | 717.496 | 27.665 | 25.94 |
| SHA-256 | 2107.391 | 28.859 | 73.02 |
| SHA-384 | 4042.171 | 59.721 | 67.68 |
| SHA-512 | 4106.533 | 61.007 | 67.31 |

### C# incremental state

On Linux x64 in Release, processing a single 64,000,000-byte SHA-256
input through the portable Engine took 952.059 ms. Direct SHA256.HashData
took 38.199 ms on the same bytes and returned the same digest. The
24.92× cost exceeds the 3× limit. This measured a whole message and
motivates selecting the native state for streamed updates too. Measure
that selection separately with 64 updates of 1,000,000 bytes against
direct IncrementalHash in the same Release program. Prepare input
before timing, include construction, snapshots and disposal on both
paths, and require equal digests.

Use the ordinary CLR reader for IncrementalHash. Only a private State
implements Unsafe<Send>. The author guarantees one live owner per
handle, no external aliases, transfer between threads at a lock boundary
and disposal once on the last owner. State cannot be shared directly.
Engine stores Mutex<State> and derives both public thread capabilities
through the ordinary shared rules. No special compiler permission,
emitted marker or public member is needed.

Validate the name with blockSize before CreateHash. Keep the resulting
byte limit and the current byte count with the private handle. Check
each input window against the remaining limit of §2 before AppendData
and advance the count only on success. Lock once per public operation.
Copy clones the guarded prefix with its byte count and limit, transferring
the fresh State into an independent mutex via a private constructor.
GetCurrentHash returns a non-consuming snapshot. Convert it to owned
bytes before releasing the guard. No input loan or handle leaves State.
A scoped guard unlocks on all paths. State drop calls Dispose once,
including for an abandoned clone. The CLR call can fail. The drop
hook must contain that failure under the failure model even on a worker, where
the program thread's uncaught handler is unavailable. Report the
failure once to Console.Error on the dropping thread. If the writer
itself fails, end the hook without retrying the report or the release.
Keep the reusable keyed wrapper common.

Register the C# selection with its measurements and common vectors.
Exercise empty and split updates, independent suffixes, repeated digests,
invalid names and transfer to a worker. The platform module still
exposes only comparison, as specified in platform-csharp §15.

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
and `js:crypto` against each native target. Check all three paths
with the same source on JavaScript. Collect failures by target and
program. The results do not imply timing guarantees.

## 9. Complete messages

Core decision A-2493 applies to digest, HMAC over one complete message,
HKDF and PBKDF2. Select Engine as in §6. Keep the reusable Mac in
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
