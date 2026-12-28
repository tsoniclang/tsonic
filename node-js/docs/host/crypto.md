## node:crypto

The public classes, handle declarations and checks also serve the
Mojo provider. The common file calls the private functions of
`src/crypto/native.ts` with native integer widths. The adapter
converts the bounds of `randomInt` to the numbers expected by the host import. Capture
the four optional scrypt parameters in one record before starting
a job. The caller keeps its options.

Use the bare crypto library and the host provider. The private native file src/crypto/native.mjs with src/crypto/native.rules.json covers missing overloads. Native asynchronous calls return Promises.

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
    constructor(handle: owned<HmacHandle>);
    update(this: mut<Hmac>, data: string): Hmac;
    update(this: mut<Hmac>, data: Slice<uint8>): Hmac;
    update(this: mut<Hmac>, data: string, encoding: string): Hmac;
    digest(this: mut<Hmac>): uint8[];
    digest(this: mut<Hmac>, encoding: string): string;
}

export class Cipher {
    constructor(handle: owned<CipherHandle>);
    update(this: mut<Cipher>, data: string): uint8[];
    update(this: mut<Cipher>, data: Slice<uint8>): uint8[];
    update(this: mut<Cipher>, data: string, inputEncoding: string): uint8[];
    final(this: mut<Cipher>): uint8[];
    final(this: mut<Cipher>, outputEncoding: string): string;
    setAAD(this: mut<Cipher>, data: Slice<uint8>): void;
    getAuthTag(this: mut<Cipher>): uint8[];
    setAutoPadding(this: mut<Cipher>, enabled: boolean): Cipher;
}

export class Decipher {
    constructor(handle: owned<DecipherHandle>);
    update(this: mut<Decipher>, data: string): uint8[];
    update(this: mut<Decipher>, data: Slice<uint8>): uint8[];
    update(this: mut<Decipher>, data: string, inputEncoding: string): uint8[];
    final(this: mut<Decipher>): uint8[];
    final(this: mut<Decipher>, outputEncoding: string): string;
    setAAD(this: mut<Decipher>, data: Slice<uint8>): void;
    setAuthTag(this: mut<Decipher>, tag: Slice<uint8>): void;
    setAutoPadding(this: mut<Decipher>, enabled: boolean): Decipher;
}

export class Sign {
    constructor(handle: owned<SignHandle>);
    update(this: mut<Sign>, data: string): Sign;
    update(this: mut<Sign>, data: Slice<uint8>): Sign;
    update(this: mut<Sign>, data: string, encoding: string): Sign;
    sign(this: mut<Sign>, privateKey: string | uint8[]): uint8[];
    sign(this: mut<Sign>, privateKey: string | uint8[], encoding: string): string;
}

export class Verify {
    constructor(handle: owned<VerifyHandle>);
    update(this: mut<Verify>, data: string): Verify;
    update(this: mut<Verify>, data: Slice<uint8>): Verify;
    update(this: mut<Verify>, data: string, encoding: string): Verify;
    verify(this: mut<Verify>, publicKey: string | uint8[], signature: Slice<uint8>): boolean;
    verify(this: mut<Verify>, publicKey: string | uint8[], signature: string, encoding: string): boolean;
}

export class ScryptOptions {
    constructor();
    N: uint32 | null;
    r: uint32 | null;
    p: uint32 | null;
    maxmem: uint32 | null;
}

export class KeyPairOptions {
    constructor();
    constructor(modulusLength: uint32);
    namedCurve: string | null;
    modulusLength: uint32 | null;
}

export class KeyPair {
    constructor(publicKey: string, privateKey: string);
    readonly publicKey: string;
    readonly privateKey: string;
}

export function hash(algorithm: string, data: string): string;
export function hash(algorithm: string, data: Slice<uint8>): string;
export function createHash(algorithm: string): Hash;
export function createHmac(algorithm: string, key: Slice<uint8>): Hmac;
export function createCipheriv(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): Cipher;
export function createDecipheriv(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): Decipher;
export function timingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean;
export function randomBytes(count: uint32): uint8[];
export function randomUUID(): string;
export function randomInt(max: uint32): uint32;
export function randomInt(min: uint32, max: uint32): uint32;
export function pbkdf2Sync(password: Slice<uint8>, salt: Slice<uint8>, iterations: uint32, keylen: uint32, digest: string): uint8[];
export function pbkdf2(password: owned<uint8[]>, salt: owned<uint8[]>, iterations: uint32, keylen: uint32, digest: string): Task<uint8[]>;
export function scryptSync(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32): uint8[];
export function scryptSync(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32, options: ScryptOptions): uint8[];
export function scrypt(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32): Task<uint8[]>;
export function scrypt(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, options: ScryptOptions): Task<uint8[]>;
export function createSign(algorithm: string): Sign;
export function createVerify(algorithm: string): Verify;
export function generateKeyPair(type: string, options: KeyPairOptions): Task<KeyPair>;
export function generateKeyPairSync(type: string, options: KeyPairOptions): KeyPair;

export class KeyObject {
    constructor(handle: owned<KeyObjectHandle>);
    readonly type: string;
    readonly asymmetricKeyType: string | null;
    readonly symmetricKeySize: uint32 | null;
    supply(target: mut<KeyInput>): void;
}
export function createPrivateKey(pem: string): KeyObject;
export function createPublicKey(pem: string): KeyObject;
export function createPublicKey(key: KeyObject): KeyObject;
export function createSecretKey(bytes: Slice<uint8>): KeyObject;
export function diffieHellman(privateKey: KeyObject, publicKey: KeyObject): uint8[];
export function hkdfSync(digest: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[];
export function hkdf(digest: string, key: owned<uint8[]>, salt: owned<uint8[]>, info: owned<uint8[]>, length: uint32): Task<uint8[]>;
export function sign(algorithm: string | null, data: Slice<uint8>, key: KeyObject): uint8[];
export function verify(algorithm: string | null, data: Slice<uint8>, key: KeyObject, signature: Slice<uint8>): boolean;
export function randomFillSync(buffer: mut<Slice<uint8>>): void;
export function randomFill(buffer: owned<uint8[]>): Task<uint8[]>;
export function getHashes(): string[];
export function getCiphers(): string[];
```

### Values and failures

Use standard host library operations. Both `hash` overloads produce
lowercase hex. Each target must implement `md5`, `sha1`, `sha256`, `sha384`,
`sha512`, `sha3-224`, `sha3-256`, `sha3-384` and `sha3-512`. The JavaScript
library passes the requested name unchanged to Node, including aliases
and provider-specific names. Programs for multiple targets cannot depend
on additional names. An unsupported digest yields
`ERR_CRYPTO_INVALID_DIGEST`, including in the two hash operations for
which Node supplies only a message.

The synchronous byte overload declares `digestBytes` in the adapter.
Node reads the supplied byte view, including its offset and length,
during that call. The view cannot escape and no copy is needed. A
provider failure propagates to the public wrapper. Test an empty view,
a view within a larger list and an unsupported algorithm.

Hash and cipher state changes through the mutable receiver. Update consumes
the current input during the call. A final result closes that state. A
second hash digest fails with ERR_CRYPTO_HASH_FINALIZED. A second HMAC
digest is empty as in Node. Never copy a
cipher or HMAC state through an operation the provider lacks.

Pass `authTagLength: 16` to Node for both cipher and decipher
construction. The host enforces the tag requirement on the shared
decipher state for both final overloads.

For authenticated decryption, provide the tag with `setAuthTag`
before `final`. A missing or incorrect tag makes `final` fail and
closes the decipher. Discard any data returned by `update` if
authentication fails. Test this on AES-256-GCM and ChaCha20-Poly1305.

Key generation accepts rsa, ec, ed25519 and x25519, with modulusLength for
RSA and namedCurve for EC. These four key families define the portable
form. Other families can need provider-specific parameters absent from
`KeyPairOptions`. Both output encodings select PEM, so Node returns text.
Metadata comes directly from the provider's opaque key object. Map an
absent optional field to null. Node copies the bytes supplied to
`createSecretKey` during the call. Import operations return handles. The host
diffieHellman operation on compatible key objects supplies key agreement.
Use the one-shot provider sign and verify operations with a nullable
algorithm for keys that specify their own algorithm. A signature mismatch
returns false. Invalid input and incompatible keys produce the host error.
Use the host length checks for random and derived bytes. Preserve the
Node error code in the native adapter. Test these limits in
`test/platform/numbers.ts`. A synchronous input is never retained.
Async inputs are owned through completion. A native callback failure
rejects its Promise. If the caller exits by an error, the host still owns
the input until the operation ends.

The handle declarations and KeyInput are in private src/crypto/state.ts.
Only the module can supply a KeyInput destination to the library method
supply. No operation returns the platform key handle to the caller.
Buffer and crypto share the encoding names in src/buffer/encoding.ts.
No raw pointer, OpenSSL engine configuration or process-wide provider
mutation belongs in a portable key interface. Byte and text encodings use
typed overloads. Only Hash offers a state copy when the provider supports it.

### Cases

The installed clients are in `contract/cases/crypto/`. Compare digest, streaming and one-shot results with host-library controls,
including SHA-3, aliases, provider extensions advertised by `getHashes`
and unsupported names. Check errors for invalid constructor arguments,
closed states, typed key operations, asynchronous requests and lengths. Exercise round trips with freshly
generated test keys, agreement of the two endpoints, RFC HKDF vectors,
authentication failure, signature mismatch, repeated finalization, invalid
lengths, partial random fills, async ownership and errors. Never print keys.

Check both validation before submitting a key generation request and
the asynchronous provider error for an RSA modulus of one bit.

For both Sign and Verify, an odd-length hex string passed to update
fails with ERR_INVALID_ARG_VALUE. Updating with bytes after sign or
verify has completed fails with ERR_CRYPTO_INVALID_STATE.

The provider rejects SHAKE128 in a PBKDF2 request at completion.
Check ERR_OSSL_XOF_DIGESTS_NOT_ALLOWED at await on Node 26.13.1.

### Files of crypto

- `contract/cases/crypto/derive.out`, `contract/cases/crypto/derive.ts`
- `contract/cases/crypto/digests.out`, `contract/cases/crypto/digests.ts`
- `contract/cases/crypto/failures.out`, `contract/cases/crypto/failures.ts`
- `contract/cases/crypto/incremental.out`, `contract/cases/crypto/incremental.ts`
- `contract/cases/crypto/md5-abc.out`, `contract/cases/crypto/md5-abc.ts`
- `contract/cases/crypto/md5-empty.out`, `contract/cases/crypto/md5-empty.ts`
- `contract/cases/crypto/operations.out`, `contract/cases/crypto/operations.ts`
- `contract/cases/crypto/random.out`, `contract/cases/crypto/random.ts`
- `contract/cases/crypto/roundtrip.out`, `contract/cases/crypto/roundtrip.ts`
- `contract/cases/crypto/sha256/abc.out`, `contract/cases/crypto/sha256/abc.ts`
- `contract/cases/crypto/sha256/bytes.out`, `contract/cases/crypto/sha256/bytes.ts`
- `contract/cases/crypto/sha256/empty.out`, `contract/cases/crypto/sha256/empty.ts`
- `contract/cases/crypto/signature.out`, `contract/cases/crypto/signature.ts`
- `contract/cases/crypto/state.out`, `contract/cases/crypto/state.ts`
- `contract/cases/crypto/wrong-algorithm.out`, `contract/cases/crypto/wrong-algorithm.ts`
- `src/crypto.ts`
- `src/crypto/native.mjs`, `src/crypto/native.rules.json`, `src/crypto/native.ts`
- `src/crypto/state.rules.json`, `src/crypto/state.ts`
