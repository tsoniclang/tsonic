## node:crypto

Use the same exports in node-js and node-native. The algorithms and
limits are in [common §§1–8](../../../common/LLD-crypto.md).

```ts
export class Hash {
    constructor(handle: owned<HashHandle>);
    update(this: mut<Hash>, data: string): Hash;
    update(this: mut<Hash>, data: Slice<uint8>): Hash;
    update(this: mut<Hash>, data: string, encoding: string): Hash;
    digest(this: mut<Hash>): uint8[];
    digest(this: mut<Hash>, encoding: string): string;
    copy(): Hash;
}

export class Hmac {
    constructor(handle: owned<HashHandle>);
    update(this: mut<Hmac>, data: string): Hmac;
    update(this: mut<Hmac>, data: Slice<uint8>): Hmac;
    update(this: mut<Hmac>, data: string, encoding: string): Hmac;
    digest(this: mut<Hmac>): uint8[];
    digest(this: mut<Hmac>, encoding: string): string;
}

export function hash(algorithm: string, data: string): string;
export function hash(algorithm: string, data: Slice<uint8>): string;
export function createHash(algorithm: string): Hash;
export function createHmac(algorithm: string, key: Slice<uint8>): Hmac;
export function timingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean;
export function randomBytes(count: uint32): uint8[];
export function randomUUID(): string;
export function randomInt(max: uint32): uint32;
export function randomInt(min: uint32, max: uint32): uint32;
export function pbkdf2Sync(password: Slice<uint8>, salt: Slice<uint8>, iterations: uint32, keylen: uint32, digest: string): uint8[];
export function hkdfSync(digest: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[];
export function randomFillSync(buffer: mut<Slice<uint8>>): void;
export function randomFill(buffer: owned<uint8[]>): Task<uint8[]>;
export function getHashes(): string[];
```

### Hashing and derivation

Use the five names from `common:hash/names` in catalog order. Validate
every algorithm before using an engine. For example `hash("SHA-256",
"abc")` returns the lower-case hex digest. A name outside the list
fails with ERR_CRYPTO_INVALID_DIGEST. Reuse the common buffer codecs
after checking the encoding in the buffer module. The default is UTF-8.

In `src/crypto/state.ts` keep a private shared message with one lock.
The private handle owns the current Engine, optional Mac prefixes
and a finished bit through this message. Updating a byte slice
consumes it during the call. Return another wrapper for the same state.
Only Hash.copy takes a snapshot for a new message. Digest closes the
message for every wrapper. Reject later updates, copies and a second
Hash digest with ERR_CRYPTO_HASH_FINALIZED. A second Hmac digest
returns empty bytes or text. No caller can import the handle.

Delegate HMAC, HKDF, PBKDF2 and equal-length comparison to the common
operations. Reject unequal lengths before touching bytes in the
comparison. Return fresh derived bytes. Propagate range errors from
the common operation. Keep the two synchronous derivations only.

### Randomness

In `src/crypto/random.ts` call Node through `node-types/crypto.d.ts`
on JavaScript. Check the integer result against the requested bounds
and round-trip the conversion. On native targets use common §§4 and
8. Reject an empty range and byte requests above 2147483647 with
ERR_OUT_OF_RANGE. Random fills affect only the selected slice.
The task form owns and returns the list. It makes no promise of
background work. UUIDs have version 4 and the RFC variant.

### Checks

Check digest vectors, split and encoded updates, independent copies,
shared finalization, invalid names, key derivation vectors and limits,
the exact catalog, equal and unequal byte ranges and random boundaries.
Use the installed clients below on both provider families.

### Files of crypto

- `contract/cases/crypto/derive.out`, `contract/cases/crypto/derive.ts`
- `contract/cases/crypto/digests.out`, `contract/cases/crypto/digests.ts`
- `contract/cases/crypto/failures.out`, `contract/cases/crypto/failures.ts`
- `contract/cases/crypto/incremental.out`, `contract/cases/crypto/incremental.ts`
- `contract/cases/crypto/md5-abc.out`, `contract/cases/crypto/md5-abc.ts`
- `contract/cases/crypto/md5-empty.out`, `contract/cases/crypto/md5-empty.ts`
- `contract/cases/crypto/operations.out`, `contract/cases/crypto/operations.ts`
- `contract/cases/crypto/random.out`, `contract/cases/crypto/random.ts`
- `contract/cases/crypto/sha256/abc.out`, `contract/cases/crypto/sha256/abc.ts`
- `contract/cases/crypto/sha256/bytes.out`, `contract/cases/crypto/sha256/bytes.ts`
- `contract/cases/crypto/sha256/empty.out`, `contract/cases/crypto/sha256/empty.ts`
- `contract/cases/crypto/state.out`, `contract/cases/crypto/state.ts`
- `contract/cases/crypto/wrong-algorithm.out`, `contract/cases/crypto/wrong-algorithm.ts`
- `src/crypto.ts`
- `src/crypto/random.ts`
- `src/crypto/state.ts`
