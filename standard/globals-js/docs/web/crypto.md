## js:globals

### Web Crypto and secure randomness

Standard defensive cryptographic operations only: secure random values, UUID,
digest, encryption and decryption, MAC, signatures, key derivation, key
wrapping and key import and export. No cryptanalysis, key recovery, offensive
primitive or custom cryptography is included. Web Crypto bindings use the
platform operation names and plain parameter data. Algorithm names, key types,
formats and usages are strings checked when used.

```ts
export class crypto {
    private constructor();
    static subtle(): SubtleCrypto;
    static getRandomValues(bytes: mut<Slice<uint8>>): void;
    static randomUUID(): string;
}

export class CryptoKeyAlgorithm {
    constructor(
        name: string,
        hash: string | null,
        modulusLength: int32 | null,
        publicExponent: uint8[] | null,
        namedCurve: string | null,
        length: int32 | null
    );
    readonly name: string;
    readonly hash: string | null;
    readonly modulusLength: int32 | null;
    readonly publicExponent: uint8[] | null;
    readonly namedCurve: string | null;
    readonly length: int32 | null;
}

export class CryptoKey {
    constructor(handle: NativeCryptoKey);
    readonly type: string;
    readonly extractable: boolean;
    readonly algorithm: CryptoKeyAlgorithm;
    usages(): string[];
    supply(target: mut<KeyInput>): void;
}

export class CryptoKeyPair {
    constructor(publicKey: owned<CryptoKey>, privateKey: owned<CryptoKey>);
    readonly publicKey: CryptoKey;
    readonly privateKey: CryptoKey;
}

export class Jwk {
    constructor(kty: string);
    readonly kty: string;
    use: string | null;
    key_ops: string[] | null;
    alg: string | null;
    kid: string | null;
    x5u: string | null;
    x5c: string[] | null;
    x5t: string | null;
    x5tS256: string | null;
    ext: boolean | null;
    n: string | null;
    e: string | null;
    d: string | null;
    p: string | null;
    q: string | null;
    dp: string | null;
    dq: string | null;
    qi: string | null;
    k: string | null;
    crv: string | null;
    x: string | null;
    y: string | null;
}

export class AesKeyGenParams {
    constructor(name: string, length: int32);
    readonly name: string;
    readonly length: int32;
}

export class AesKeyImportParams {
    constructor(name: string);
    readonly name: string;
}

export class AesCbcParams {
    constructor(name: string, iv: Slice<uint8>);
    readonly name: string;
    readonly iv: uint8[];
}

export class AesCtrParams {
    constructor(name: string, counter: Slice<uint8>, length: int32);
    readonly name: string;
    readonly counter: uint8[];
    readonly length: int32;
}

export class AesGcmParams {
    constructor(name: string, iv: Slice<uint8>);
    readonly name: string;
    readonly iv: uint8[];
    additionalData: uint8[] | null;
    tagLength: int32 | null;
}

export class AesKwParams {
    constructor(name: string);
    readonly name: string;
}

export class HmacParams {
    constructor(name: string);
    readonly name: string;
}

export class HmacImportParams {
    constructor(name: string, hash: string);
    readonly name: string;
    readonly hash: string;
    length: int32 | null;
}

export class HmacKeyGenParams {
    constructor(name: string, hash: string);
    readonly name: string;
    readonly hash: string;
    length: int32 | null;
}

export class RsaHashedKeyGenParams {
    constructor(name: string, modulusLength: int32, publicExponent: Slice<uint8>, hash: string);
    readonly name: string;
    readonly modulusLength: int32;
    readonly publicExponent: uint8[];
    readonly hash: string;
}

export class RsaHashedImportParams {
    constructor(name: string, hash: string);
    readonly name: string;
    readonly hash: string;
}

export class RsaPssParams {
    constructor(name: string, saltLength: int32);
    readonly name: string;
    readonly saltLength: int32;
}

export class RsaOaepParams {
    constructor(name: string);
    readonly name: string;
    label: uint8[] | null;
}

export class EcKeyGenParams {
    constructor(name: string, namedCurve: string);
    readonly name: string;
    readonly namedCurve: string;
}

export class EcKeyImportParams {
    constructor(name: string, namedCurve: string);
    readonly name: string;
    readonly namedCurve: string;
}

export class EcdsaParams {
    constructor(name: string, hash: string);
    readonly name: string;
    readonly hash: string;
}

export class EcdhKeyDeriveParams {
    constructor(name: string, publicKey: CryptoKey);
    readonly name: string;
    readonly publicKey: CryptoKey;
}

export class HkdfParams {
    constructor(name: string, hash: string, salt: Slice<uint8>, info: Slice<uint8>);
    readonly name: string;
    readonly hash: string;
    readonly salt: uint8[];
    readonly info: uint8[];
}

export class Pbkdf2Params {
    constructor(name: string, hash: string, salt: Slice<uint8>, iterations: int32);
    readonly name: string;
    readonly hash: string;
    readonly salt: uint8[];
    readonly iterations: int32;
}

export class Ed25519Params {
    constructor(name: string);
    readonly name: string;
}

export class X25519Params {
    constructor(name: string);
    readonly name: string;
}

export class X25519KeyDeriveParams {
    constructor(name: string, publicKey: CryptoKey);
    readonly name: string;
    readonly publicKey: CryptoKey;
}

export type ImportKeyAlgorithm =
    | string
    | AesKeyImportParams
    | HmacImportParams
    | RsaHashedImportParams
    | EcKeyImportParams
    | Ed25519Params
    | X25519Params;

export class SubtleCrypto {
    constructor(handle: NativeSubtleCrypto);
    digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]>;
    encrypt(
        algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]>;
    decrypt(
        algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]>;
    sign(
        algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]>;
    verify(
        algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>,
        key: CryptoKey,
        signature: owned<uint8[]>,
        data: owned<uint8[]>
    ): Task<boolean>;
    generateKey(
        algorithm: owned<AesKeyGenParams | HmacKeyGenParams>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey>;
    generateKey(
        algorithm: owned<RsaHashedKeyGenParams | EcKeyGenParams | Ed25519Params | X25519Params>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKeyPair>;
    importKey(
        format: string,
        keyData: owned<uint8[]>,
        algorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey>;
    importKey(
        format: string,
        keyData: owned<Jwk>,
        algorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey>;
    exportKey(format: string, key: CryptoKey): Task<uint8[]>;
    exportJwk(key: CryptoKey): Task<Jwk>;
    deriveBits(
        algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>,
        baseKey: CryptoKey,
        length: int32 | null
    ): Task<uint8[]>;
    deriveKey(
        algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>,
        baseKey: CryptoKey,
        derivedKeyAlgorithm: owned<AesKeyGenParams | HmacKeyGenParams>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey>;
    wrapKey(
        format: string,
        key: CryptoKey,
        wrappingKey: CryptoKey,
        wrapAlgorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | AesKwParams>
    ): Task<uint8[]>;
    unwrapKey(
        format: string,
        wrappedKey: owned<uint8[]>,
        unwrappingKey: CryptoKey,
        unwrapAlgorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | AesKwParams>,
        unwrappedKeyAlgorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey>;
}
```

```ts
// src/crypto/handles.ts (internal handles, not exported from globals.ts)
export declare class NativeSubtleCrypto implements ImplicitlyCopyable {
    private constructor();
}
export declare class NativeCryptoKey implements ImplicitlyCopyable {
    private constructor();
}
export class KeyInput {
    value: NativeCryptoKey | null;
    constructor();
}
```

**Behavior.** `getRandomValues` fills the caller's array in place and fails
synchronously with `Error` prefix `ERR_INVALID_ARG_VALUE` when its length
exceeds 65536 bytes. `randomUUID` returns a version-4 UUID text. `subtle` is
the platform Web Crypto implementation. `CryptoKey.type` is one of the literal
text values `public`, `private` or `secret`. `CryptoKey.usages()` returns an
owned copy of the literal usage names `encrypt`, `decrypt`, `sign`, `verify`,
`deriveKey`, `deriveBits`, `wrapKey` or `unwrapKey`. `CryptoKey.algorithm`
returns an owned plain-data snapshot. `CryptoKeyPair` carries its two immutable
keys. Every key usage input is an owned string array whose entries must be in
that literal set.

`Jwk` is a concrete typed JWK record. Its constructor sets `kty` and
initializes every other field to null. `kty` is readonly and must be `RSA`,
`EC`, `oct` or `OKP`. Other nullable fields hold standard JWK members `use`,
`key_ops`, `alg`, `kid`, `x5u`, `x5c`, `x5t`, `x5tS256` and `ext`, plus key
parameters `n`, `e`, `d`, `p`, `q`, `dp`, `dq`, `qi`, `k`, `crv`, `x` and `y`.
`x5tS256` maps to the platform `x5t#S256` member. `use` is `sig` or `enc` and
`key_ops` entries use the literal usage names. `crv` is `P-256`, `P-384` or
`P-521` for `EC`, and `Ed25519` or `X25519` for `OKP`. No JSON text is parsed
or produced.

Byte key formats are `raw`, `pkcs8` and `spki`. The `Jwk` overload of
`importKey` requires format `jwk`. Digest and hash
names are `SHA-1`, `SHA-256`, `SHA-384` and `SHA-512`. Algorithm names are
`AES-CBC`, `AES-CTR`, `AES-GCM`, `AES-KW`, `HMAC`, `RSA-OAEP`, `RSA-PSS`,
`ECDSA`, `ECDH`, `HKDF`, `PBKDF2`, `Ed25519` and `X25519`. Named curves are
`P-256`, `P-384` and `P-521`. At the operation boundary Tsonic matches algorithm and hash
names without regard to ASCII case. It preserves the spelling stored in
the parameter object, sends the canonical name to the provider and rejects
spaces or non-ASCII substitutes such as long s in `ſha-256`. Node accepts
`sha-256` and `aEs-GcM`. The format, usage, curve and JWK fields remain
case-sensitive, as in Node. A missing or mismatched value fails the returned task with `Error`
prefix `ERR_INVALID_ARG_VALUE`.

AES key generation and import require the matching AES parameter class and
name. `generateKey` returns one `CryptoKey` for `AES-CBC`, `AES-CTR`,
`AES-GCM`, `AES-KW` and `HMAC`, and a `CryptoKeyPair` for `RSA-OAEP`,
`RSA-PSS`, `ECDSA`, `ECDH`, `Ed25519` and `X25519`. `importKey` accepts `raw`
bytes for AES and HMAC, and for non-extractable derivation keys named
`HKDF` or `PBKDF2` by a string. Use typed parameter objects for the other
algorithms. Asymmetric imports accept `pkcs8` or `spki`. EC, Ed25519 and
X25519 also accept raw public keys. It also accepts an owned `Jwk` record
with format `jwk` for RSA, EC, oct, Ed25519 and X25519 keys. A format and
algorithm mismatch fails the task.
`exportKey` accepts only `raw`, `pkcs8` and `spki` and requires an extractable
key. Format `jwk` fails with `ERR_INVALID_ARG_VALUE`. Otherwise a
non-extractable key fails with `Error` prefix `ERR_INVALID_ACCESS`. `exportJwk`
returns an owned `Jwk` snapshot for an extractable key and otherwise fails
with `ERR_INVALID_ACCESS`. It is the natural object-export name because a
Tsonic overload cannot differ only by the runtime format text. `encrypt` and `decrypt` use AES-CBC, AES-CTR, AES-GCM or RSA-OAEP. AES-KW belongs to key wrapping.
`sign` and `verify` use HMAC, RSA-PSS, ECDSA or Ed25519. `Ed25519` and
`X25519` are platform Web Crypto operations. `X25519Params` names X25519 for
key generation and import. `X25519KeyDeriveParams` carries the X25519 name and
peer public key for `deriveBits` and `deriveKey`. ECDH and X25519 accept a null
length for the full result. The provider handles explicit lengths. For example,
X25519 on Node returns 32 bytes for null or 256 and 16 for 128, and rejects
512 with an operation error mapped to `ERR_INVALID_ARG_VALUE`. No curve
arithmetic is implemented in Tsonic. HKDF and PBKDF2 require a length.
`deriveKey` derives an AES or HMAC
key from HKDF, PBKDF2, ECDH or X25519.
`wrapKey` and `unwrapKey` accept the four AES modes. Algorithm constructors
copy `Slice<uint8>` parameters synchronously into stored `uint8[]` arrays.
Options with arrays use `uint8[] | null` or `uint8[]`.

**Ownership and errors.** Every `subtle` operation returns a `Task`.
Invalid algorithm names, mismatched parameter names, invalid formats, invalid
usages, wrong key usage or type, malformed ciphertext, bad tags, unsupported
formats and algorithm availability are task failures, not sync throws. Async
byte and JWK inputs (`data`, `signature`, `keyData`, `wrappedKey`) are owned
`uint8[]` or owned `Jwk`. Async algorithm objects and usage arrays are owned so
no input loan crosses the await. Results are owned `uint8[]`, `boolean`, owned
keys or owned `Jwk` snapshots.
KeyInput is a private operation input, like NativeCryptoKey. Only the
wrapper can give a key to such an input. The public API has no raw getter.
`CryptoKey` is an immutable handle with no close duty. The platform owns key
material and concurrent reads are allowed. No key material is logged or
included in error text. `CryptoKeyAlgorithm`, `CryptoKeyPair` and `Jwk` are
owned plain-data value snapshots. `CryptoKey.usages()`, `Jwk.key_ops`,
`Jwk.x5c` and result arrays are owned copies. Mutating an array inside a
returned snapshot changes only that snapshot. The native provider reports use of a key with a different algorithm as
`InvalidAccessError`, mapped to `ERR_INVALID_ACCESS`. An import task takes ownership of its Jwk. The platform reads its fields
and arrays during import. No wrapper retains them after completion.

**JavaScript implementation.** `crypto.mjs` calls the platform global `crypto`,
its `getRandomValues`, `randomUUID` and `subtle` methods. It maps the plain
algorithm classes to ordinary Web Crypto algorithm objects with the matching
`name` and fields and calls the standard subtle methods. It maps `Jwk` fields
to and from the platform JWK object without JSON text, with `x5tS256` mapped to
platform `x5t#S256`. A platform export supplies `kty` as text and
`ext` as a boolean. Generation and derivation share the same builder for
symmetric key parameters. The two key-agreement forms take a public key,
and only HKDF and PBKDF2 take a hash and salt. Rejections from this
platform carry the error name and message. `exportJwk` calls platform `exportKey("jwk", key)` and
the `Jwk` overload of `importKey` calls platform `importKey("jwk", ...)`.
X25519 and Ed25519 use the platform algorithm names and key operations.
`crypto/model.ts` defines the parameter and JWK classes.
`crypto.ts` uses `crypto/validation.ts` to check names, formats, types and
usages before calling the bridge. Invalid arguments give
`ERR_INVALID_ARG_VALUE`. `crypto/operations.ts` builds owned records
for the cipher and asymmetric key generation operations. `crypto.rules.json` marks
subtle operations asynchronous, failing, program-thread, with no program
callbacks, keys immutable, and owned inputs kept only for the task lifetime.
Native calls return Promise and the target converts to Task under design
section 8. No runtime helper is added here. `crypto.subtle()` returns a runtime
service method. Only compile-time values can be static constants. No custom
cryptographic algorithm or extra key store is implemented.

**Omissions.** No JSON parser or serializer is used for JWK. Only concrete
`Jwk` records cross the boundary. `X25519` and `Ed25519` are platform Web Crypto
operations, and no curve arithmetic or other algorithm is implemented in
Tsonic. Platform availability or algorithm naming failures fail the returned
task. ECDH P-256, P-384 and P-521 is covered through `EcKeyGenParams` and
`EcdhKeyDeriveParams`. Legacy `RSAES-PKCS1-v1_5` encryption is omitted because
RSA-OAEP is the supported public-key encryption binding. Non-extractable key
persistence, serialization, hardware key enumeration and non-standard
primitives are omitted. SHA-1 digest is included only for standard
compatibility and is not recommended for new signatures. No custom
cryptography or offensive use is designed.

**Installed cases in contract/cases/crypto**

- bytes checks the random range, UUID form and a platform digest.
- encrypt, format and auth exercise the cipher modes, MAC verification and invalid inputs.
- keys and wrap cover raw and JWK conversions, wrapping and export restrictions.
- derive and agreement exercise derivation and ephemeral key agreement.
- public checks standard host signature and public key operations.
- options checks parameter fields and copies of byte inputs.
- pairs checks key pair construction and public fields with ephemeral keys.
- interchange checks byte and JWK imports of ephemeral keys, including optional metadata.
- validation checks mixed case, exact formats and usages, full and shorter
  X25519 output, key access and errors at await. Wrap and derive cover the
  provider rejecting incompatible usages. Public-key encryption checks the
  default and explicit label. Tests never log key material.

The public checks reject an oversized random buffer, an unknown digest
and a nonextractable key before the native operation. The private key
input always comes from a CryptoKey. The internal error for a missing
handle names that producer.


## Published examples

The installed client `crypto/vectors.ts` checks a shared table. Each row
names its source and example. Full runs include all 87 rows. A selected
run skips only the 16,777,216-iteration example in RFC 6070.

- All seven [HKDF examples](https://www.rfc-editor.org/rfc/rfc5869#appendix-A)
  and all six [PBKDF2 examples](https://www.rfc-editor.org/rfc/rfc6070#section-2)
  check the requested bytes.
- The seven [HMAC cases](https://www.rfc-editor.org/rfc/rfc4231#section-4)
  use each supported SHA-2 hash. Case 5 checks the published prefix.
- NIST [CBC](https://csrc.nist.gov/CSRC/media/Projects/Cryptographic-Standards-and-Guidelines/documents/examples/AES_CBC.pdf)
  and [CTR](https://csrc.nist.gov/CSRC/media/Projects/Cryptographic-Standards-and-Guidelines/documents/examples/AES_CTR.pdf)
  use all three key sizes. CBC checks four published blocks and the
  additional padding block required by Web Crypto through decryption.
  All 18 [GCM examples](https://csrc.nist.gov/CSRC/media/Projects/Cryptographic-Standards-and-Guidelines/documents/examples/AES_GCM.pdf)
  check the tag and ciphertext.
- The [ECDSA signatures](https://www.rfc-editor.org/rfc/rfc6979#appendix-A.2.5)
  for P-256, P-384 and P-521 cover both messages and every supported
  hash. Verification uses the published public points and signatures.
- [NIST CAVS 11.4](https://csrc.nist.gov/CSRC/media/Projects/Cryptographic-Algorithm-Validation-Program/documents/dss/186-3rsatestvectors.zip)
  supplies the first 2048-bit PSS case for each supported SHA-2 hash.
  The [RSA Laboratories examples](https://github.com/pyca/cryptography/blob/main/vectors/cryptography_vectors/asymmetric/RSA/pkcs-1v2-1d2-vec/oaep-vect.txt)
  10.1 and 10.2 check OAEP decryption with the published test key.

SHA-224 and RSASSA-PKCS1-v1_5 are outside the public contract.

### Files of crypto

- `contract/cases/crypto/interchange.out`, `contract/cases/crypto/interchange.ts`
- `contract/cases/crypto/validation.out`, `contract/cases/crypto/validation.ts`
- `contract/cases/crypto/agreement.out`, `contract/cases/crypto/agreement.ts`
- `contract/cases/crypto/auth.out`, `contract/cases/crypto/auth.ts`
- `contract/cases/crypto/bytes.out`, `contract/cases/crypto/bytes.ts`
- `contract/cases/crypto/derive.out`, `contract/cases/crypto/derive.ts`
- `contract/cases/crypto/encrypt.out`, `contract/cases/crypto/encrypt.ts`
- `contract/cases/crypto/format.out`, `contract/cases/crypto/format.ts`
- `contract/cases/crypto/keys.out`, `contract/cases/crypto/keys.ts`
- `contract/cases/crypto/options.out`, `contract/cases/crypto/options.ts`
- `contract/cases/crypto/pairs.out`, `contract/cases/crypto/pairs.ts`
- `contract/cases/crypto/public.out`, `contract/cases/crypto/public.ts`
- `contract/cases/crypto/wrap.out`, `contract/cases/crypto/wrap.ts`
- `src/crypto.mjs`, `src/crypto.rules.json`, `src/crypto.ts`
- `src/crypto/handles.rules.json`, `src/crypto/handles.ts`
- `src/crypto/model.ts`
- `src/crypto/operations.ts`
- `src/crypto/validation.ts`
