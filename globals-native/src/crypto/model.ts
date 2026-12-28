// Plain Web Crypto snapshot records and algorithm parameter value classes.

function copyBytesOrNull(source: uint8[] | null): uint8[] | null {
    if (source === null) return null;
    return [...source];
}

export class CryptoKeyAlgorithm {
    readonly name: string;
    readonly hash: string | null;
    readonly modulusLength: int32 | null;
    readonly publicExponent: uint8[] | null;
    readonly namedCurve: string | null;
    readonly length: int32 | null;

    constructor(
        name: string,
        hash: string | null,
        modulusLength: int32 | null,
        publicExponent: uint8[] | null,
        namedCurve: string | null,
        length: int32 | null
    ) {
        this.name = name;
        this.hash = hash;
        this.modulusLength = modulusLength;
        this.publicExponent = copyBytesOrNull(publicExponent);
        this.namedCurve = namedCurve;
        this.length = length;
    }
}

export class Jwk {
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

    constructor(kty: string) {
        this.kty = kty;
        this.use = null;
        this.key_ops = null;
        this.alg = null;
        this.kid = null;
        this.x5u = null;
        this.x5c = null;
        this.x5t = null;
        this.x5tS256 = null;
        this.ext = null;
        this.n = null;
        this.e = null;
        this.d = null;
        this.p = null;
        this.q = null;
        this.dp = null;
        this.dq = null;
        this.qi = null;
        this.k = null;
        this.crv = null;
        this.x = null;
        this.y = null;
    }
}

export class AesKeyGenParams {
    readonly name: string;
    readonly length: int32;

    constructor(name: string, length: int32) {
        this.name = name;
        this.length = length;
    }
}

export class AesKeyImportParams {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

export class AesCbcParams {
    readonly name: string;
    readonly iv: uint8[];

    constructor(name: string, iv: Slice<uint8>) {
        this.name = name;
        this.iv = [...iv];
    }
}

export class AesCtrParams {
    readonly name: string;
    readonly counter: uint8[];
    readonly length: int32;

    constructor(name: string, counter: Slice<uint8>, length: int32) {
        this.name = name;
        this.counter = [...counter];
        this.length = length;
    }
}

export class AesGcmParams {
    readonly name: string;
    readonly iv: uint8[];
    additionalData: uint8[] | null;
    tagLength: int32 | null;

    constructor(name: string, iv: Slice<uint8>) {
        this.name = name;
        this.iv = [...iv];
        this.additionalData = null;
        this.tagLength = null;
    }
}

export class AesKwParams {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

export class HmacParams {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

export class HmacImportParams {
    readonly name: string;
    readonly hash: string;
    length: int32 | null;

    constructor(name: string, hash: string) {
        this.name = name;
        this.hash = hash;
        this.length = null;
    }
}

export class HmacKeyGenParams {
    readonly name: string;
    readonly hash: string;
    length: int32 | null;

    constructor(name: string, hash: string) {
        this.name = name;
        this.hash = hash;
        this.length = null;
    }
}

export class RsaHashedKeyGenParams {
    readonly name: string;
    readonly modulusLength: int32;
    readonly publicExponent: uint8[];
    readonly hash: string;

    constructor(name: string, modulusLength: int32, publicExponent: Slice<uint8>, hash: string) {
        this.name = name;
        this.modulusLength = modulusLength;
        this.publicExponent = [...publicExponent];
        this.hash = hash;
    }
}

export class RsaHashedImportParams {
    readonly name: string;
    readonly hash: string;

    constructor(name: string, hash: string) {
        this.name = name;
        this.hash = hash;
    }
}

export class RsaPssParams {
    readonly name: string;
    readonly saltLength: int32;

    constructor(name: string, saltLength: int32) {
        this.name = name;
        this.saltLength = saltLength;
    }
}

export class RsaOaepParams {
    readonly name: string;
    label: uint8[] | null;

    constructor(name: string) {
        this.name = name;
        this.label = null;
    }
}

export class EcKeyGenParams {
    readonly name: string;
    readonly namedCurve: string;

    constructor(name: string, namedCurve: string) {
        this.name = name;
        this.namedCurve = namedCurve;
    }
}

export class EcKeyImportParams {
    readonly name: string;
    readonly namedCurve: string;

    constructor(name: string, namedCurve: string) {
        this.name = name;
        this.namedCurve = namedCurve;
    }
}

export class EcdsaParams {
    readonly name: string;
    readonly hash: string;

    constructor(name: string, hash: string) {
        this.name = name;
        this.hash = hash;
    }
}

export class HkdfParams {
    readonly name: string;
    readonly hash: string;
    readonly salt: uint8[];
    readonly info: uint8[];

    constructor(name: string, hash: string, salt: Slice<uint8>, info: Slice<uint8>) {
        this.name = name;
        this.hash = hash;
        this.salt = [...salt];
        this.info = [...info];
    }
}

export class Pbkdf2Params {
    readonly name: string;
    readonly hash: string;
    readonly salt: uint8[];
    readonly iterations: int32;

    constructor(name: string, hash: string, salt: Slice<uint8>, iterations: int32) {
        this.name = name;
        this.hash = hash;
        this.salt = [...salt];
        this.iterations = iterations;
    }
}

export class Ed25519Params {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

export class X25519Params {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

export type ImportKeyAlgorithm =
    | string
    | AesKeyImportParams
    | HmacImportParams
    | RsaHashedImportParams
    | EcKeyImportParams
    | Ed25519Params
    | X25519Params;
