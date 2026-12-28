# Web APIs

## streams.ts

    export class StreamStrategy implements ImplicitlyCopyable {
        constructor(highWaterMark: int64);
        readonly highWaterMark: int64;
    }

    export class PipeToOptions implements Copyable {
        constructor();
        preventClose: boolean | null;
        preventAbort: boolean | null;
        preventCancel: boolean | null;
        signal: AbortSignal | null;
    }

    export class ReadableStreamDefaultController implements Copyable {
        constructor(handle: NativeReadableStreamDefaultController);
        enqueue(chunk: owned<uint8[]>): void;
        close(): void;
        error(message: string): void;
        desiredSize(): int64 | null;
    }

    export class ReadableStreamSource {
        constructor();
        start: ((controller: ReadableStreamDefaultController) => Task<void>) | null;
        pull: ((controller: ReadableStreamDefaultController) => Task<void>) | null;
        cancel: ((reason: string) => Task<void>) | null;
    }

    export class ReadableStreamReadResult {
        constructor(done: boolean, value: owned<uint8[] | null>);
        readonly done: boolean;
        readonly value: uint8[] | null;
    }

    export class ReadableStreamDefaultReader implements Copyable {
        constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Shared<StreamLifetime> | null>);
        read(): Task<ReadableStreamReadResult>;
        cancel(reason: string): Task<void>;
        releaseLock(): void;
        closed(): Task<void>;
    }

    export class ReadableStream implements Copyable {
        constructor(handle: NativeReadableStream);
        constructor(source: owned<AsyncSequence<uint8[]>>, lifetime: owned<StreamLifetime>);
        constructor(handle: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>);
        constructor();
        constructor(source: owned<ReadableStreamSource>);
        constructor(source: owned<ReadableStreamSource>, strategy: StreamStrategy);
        static from(source: owned<AsyncSequence<uint8[]>>): ReadableStream;
        static from(data: owned<uint8[]>): ReadableStream;
        values(): AsyncSequence<uint8[]>;
        getReader(): ReadableStreamDefaultReader;
        locked(): boolean;
        cancel(reason: string): Task<void>;
        pipeTo(destination: WritableStream): Task<void>;
        pipeTo(destination: WritableStream, options: PipeToOptions): Task<void>;
        pipeThrough(transform: TransformStream): ReadableStream;
        tee(): ReadableStream[];
    }

    export class WritableStreamDefaultController implements Copyable {
        constructor(handle: NativeWritableStreamDefaultController);
        error(message: string): void;
        signal(): AbortSignal;
    }

    export class WritableStreamSink {
        constructor();
        write: ((chunk: owned<uint8[]>, controller: WritableStreamDefaultController) => Task<void>) | null;
        close: (() => Task<void>) | null;
        abort: ((reason: string) => Task<void>) | null;
    }

    export class WritableStreamDefaultWriter implements Copyable {
        constructor(handle: NativeWritableStreamDefaultWriter);
        write(chunk: owned<uint8[]>): Task<void>;
        close(): Task<void>;
        abort(reason: string): Task<void>;
        releaseLock(): void;
        closed(): Task<void>;
        ready(): Task<void>;
        desiredSize(): int64 | null;
    }

    export class WritableStream implements Copyable {
        constructor(handle: NativeWritableStream);
        constructor();
        constructor(sink: owned<WritableStreamSink>);
        constructor(sink: owned<WritableStreamSink>, strategy: StreamStrategy);
        pipeFrom(source: NativeReadableStream, options: PipeToOptions): Task<void>;
        getWriter(): WritableStreamDefaultWriter;
        locked(): boolean;
        abort(reason: string): Task<void>;
        close(): Task<void>;
    }

    export class TransformStreamDefaultController implements Copyable {
        constructor(handle: NativeTransformStreamDefaultController);
        enqueue(chunk: owned<uint8[]>): void;
        terminate(): void;
        error(message: string): void;
        desiredSize(): int64 | null;
    }

    export class TransformStreamTransformer {
        constructor();
        start: ((controller: TransformStreamDefaultController) => Task<void>) | null;
        transform: ((chunk: owned<uint8[]>, controller: TransformStreamDefaultController) => Task<void>) | null;
        flush: ((controller: TransformStreamDefaultController) => Task<void>) | null;
    }

    export class TransformStream implements Copyable {
        constructor();
        constructor(transformer: owned<TransformStreamTransformer>);
        constructor(transformer: owned<TransformStreamTransformer>, writableStrategy: StreamStrategy, readableStrategy: StreamStrategy);
        pipeFrom(source: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>): ReadableStream;
        readable(): ReadableStream;
        writable(): WritableStream;
    }

    export class CompressionStream implements Copyable {
        constructor(format: string);
        readable(): ReadableStream;
        writable(): WritableStream;
    }

    export class DecompressionStream implements Copyable {
        constructor(format: string);
        readable(): ReadableStream;
        writable(): WritableStream;
    }

## fetch.ts

    export class HeaderPair {
        constructor(name: string, value: string);
        readonly name: string;
        readonly value: string;
    }

    export class HeaderEntry {
        constructor(name: string, value: string);
        readonly name: string;
        readonly value: string;
    }

    export class Headers implements Copyable {
        constructor();
        constructor(pairs: Slice<HeaderPair>);
        constructor(init: Headers);
        append(this: mut<Headers>, name: string, value: string): void;
        set(this: mut<Headers>, name: string, value: string): void;
        get(name: string): string | null;
        getSetCookie(): string[];
        has(name: string): boolean;
        delete(this: mut<Headers>, name: string): void;
        entries(): HeaderEntry[];
        keys(): string[];
        values(): string[];
        count(): uint32;
        forEach(callback: (entry: HeaderEntry) => void): void;
    }

    export class Blob implements ImplicitlyCopyable {
        constructor(handle: NativeBlob);
        prepare(target: mut<FetchInput<NativeBlob>>): void;
        constructor(data: Slice<uint8>, mediaType: string);
        constructor(text: string, mediaType: string);
        readonly size: int64;
        readonly type: string;
        bytes(): Task<uint8[]>;
        text(): Task<string>;
        stream(): ReadableStream;
        slice(start: int64): Blob;
        slice(start: int64, end: int64): Blob;
        slice(start: int64, end: int64, mediaType: string): Blob;
    }

    export class File implements ImplicitlyCopyable {
        prepare(target: mut<FetchInput<NativeBlob>>): void;
        constructor(data: Slice<uint8>, name: string, mediaType: string, lastModified: int64);
        readonly name: string;
        readonly lastModified: int64;
        readonly size: int64;
        readonly type: string;
        bytes(): Task<uint8[]>;
        text(): Task<string>;
        stream(): ReadableStream;
        slice(start: int64): Blob;
        slice(start: int64, end: int64): Blob;
        slice(start: int64, end: int64, mediaType: string): Blob;
        blob(): Blob;
    }

    export class FormDataEntry {
        constructor(name: string, text: string | null, bytes: uint8[] | null, fileName: string | null);
        readonly name: string;
        readonly text: string | null;
        readonly bytes: uint8[] | null;
        readonly fileName: string | null;
    }

    export class FormData implements Copyable {
        constructor(handle: NativeFormData);
        prepare(target: mut<FetchInput<NativeFormData>>): void;
        constructor();
        append(this: mut<FormData>, name: string, value: string): void;
        append(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void;
        append(this: mut<FormData>, name: string, value: Blob): void;
        append(this: mut<FormData>, name: string, value: Blob, fileName: string): void;
        append(this: mut<FormData>, name: string, value: File): void;
        append(this: mut<FormData>, name: string, value: File, fileName: string): void;
        set(this: mut<FormData>, name: string, value: string): void;
        set(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void;
        set(this: mut<FormData>, name: string, value: Blob): void;
        set(this: mut<FormData>, name: string, value: Blob, fileName: string): void;
        set(this: mut<FormData>, name: string, value: File): void;
        set(this: mut<FormData>, name: string, value: File, fileName: string): void;
        get(name: string): string | null;
        getBytes(name: string): uint8[] | null;
        getAll(name: string): (string | uint8[])[];
        has(name: string): boolean;
        delete(this: mut<FormData>, name: string): void;
        entries(): FormDataEntry[];
        count(): uint32;
        forEach(callback: (entry: FormDataEntry) => void): void;
    }

    export class RequestInit {
        constructor();
        method: string | null;
        headers: Headers | null;
        body: string | uint8[] | ReadableStream | FormData | Blob | null;
        redirect: string | null;
        mode: string | null;
        credentials: string | null;
        cache: string | null;
        integrity: string | null;
        keepalive: boolean | null;
        signal: AbortSignal | null;
        referrer: string | null;
        referrerPolicy: string | null;
        duplex: string | null;
        priority: string | null;
    }

    export class Request implements Copyable {
        prepare(target: mut<FetchInput<NativeRequest>>): void;
        constructor(input: string);
        constructor(input: string, init: RequestInit);
        constructor(input: URL);
        constructor(input: URL, init: RequestInit);
        constructor(input: Request);
        constructor(input: Request, init: RequestInit);
        readonly url: string;
        readonly method: string;
        readonly headers: Headers;
        readonly redirect: string;
        readonly mode: string;
        readonly credentials: string;
        readonly cache: string;
        readonly integrity: string;
        readonly keepalive: boolean;
        readonly destination: string;
        readonly referrer: string;
        readonly referrerPolicy: string;
        readonly signal: AbortSignal;
        bodyUsed(): boolean;
        body(this: mut<Request>): ReadableStream | null;
        values(this: mut<Request>): AsyncSequence<uint8[]> | null;
        bytes(this: mut<Request>): Task<uint8[]>;
        text(this: mut<Request>): Task<string>;
        blob(this: mut<Request>): Task<Blob>;
        formData(this: mut<Request>): Task<FormData>;
        clone(this: mut<Request>): Request;
    }

    export class ResponseInit {
        constructor();
        status: int32 | null;
        statusText: string | null;
        headers: Headers | null;
    }

    export class Response {
        constructor(handle: NativeResponse, hold: owned<BodyHold>);
        constructor();
        constructor(body: Slice<uint8>);
        constructor(body: Slice<uint8>, init: ResponseInit);
        constructor(body: string);
        constructor(body: string, init: ResponseInit);
        constructor(body: owned<ReadableStream>);
        constructor(body: owned<ReadableStream>, init: ResponseInit);
        constructor(body: FormData);
        constructor(body: FormData, init: ResponseInit);
        constructor(body: Blob);
        constructor(body: Blob, init: ResponseInit);
        constructor(body: null);
        constructor(body: null, init: ResponseInit);
        static redirect(url: string, status: int32): Response;
        static error(): Response;
        readonly status: int32;
        readonly statusText: string;
        readonly ok: boolean;
        readonly headers: Headers;
        readonly url: string;
        readonly redirected: boolean;
        readonly type: string;
        bodyUsed(): boolean;
        body(this: mut<Response>): ReadableStream | null;
        values(this: mut<Response>): AsyncSequence<uint8[]> | null;
        bytes(this: mut<Response>): Task<uint8[]>;
        text(this: mut<Response>): Task<string>;
        blob(this: mut<Response>): Task<Blob>;
        formData(this: mut<Response>): Task<FormData>;
        clone(this: mut<Response>): Response;
        readChunk(this: mut<Response>): Task<uint8[] | null>;
        cancelBody(this: mut<Response>): void;
    }

    export function fetch(input: string): Task<Response>;
    export function fetch(input: string, init: owned<RequestInit>): Task<Response>;
    export function fetch(input: URL): Task<Response>;
    export function fetch(input: URL, init: owned<RequestInit>): Task<Response>;
    export function fetch(input: Request): Task<Response>;
    export function fetch(input: Request, init: owned<RequestInit>): Task<Response>;

## crypto.ts

    export class crypto {
        static subtle(): SubtleCrypto;
        static getRandomValues(bytes: mut<Slice<uint8>>): void;
        static randomUUID(): string;
    }

    export class CryptoKeyAlgorithm {
        constructor(name: string, hash: string | null, modulusLength: int32 | null, publicExponent: uint8[] | null, namedCurve: string | null, length: int32 | null);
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

    export type ImportKeyAlgorithm = | string | AesKeyImportParams | HmacImportParams | RsaHashedImportParams | EcKeyImportParams | Ed25519Params | X25519Params;

    export class SubtleCrypto {
        constructor(handle: NativeSubtleCrypto);
        digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]>;
        encrypt(algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>, key: CryptoKey, data: owned<uint8[]>): Task<uint8[]>;
        decrypt(algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>, key: CryptoKey, data: owned<uint8[]>): Task<uint8[]>;
        sign(algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>, key: CryptoKey, data: owned<uint8[]>): Task<uint8[]>;
        verify(algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>, key: CryptoKey, signature: owned<uint8[]>, data: owned<uint8[]>): Task<boolean>;
        generateKey(algorithm: owned<AesKeyGenParams | HmacKeyGenParams>, extractable: boolean, usages: owned<string[]>): Task<CryptoKey>;
        generateKey(algorithm: owned<RsaHashedKeyGenParams | EcKeyGenParams | Ed25519Params | X25519Params>, extractable: boolean, usages: owned<string[]>): Task<CryptoKeyPair>;
        importKey(format: string, keyData: owned<uint8[]>, algorithm: owned<ImportKeyAlgorithm>, extractable: boolean, usages: owned<string[]>): Task<CryptoKey>;
        importKey(format: string, keyData: owned<Jwk>, algorithm: owned<ImportKeyAlgorithm>, extractable: boolean, usages: owned<string[]>): Task<CryptoKey>;
        exportKey(format: string, key: CryptoKey): Task<uint8[]>;
        exportJwk(key: CryptoKey): Task<Jwk>;
        deriveBits(algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>, baseKey: CryptoKey, length: int32 | null): Task<uint8[]>;
        deriveKey(algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>, baseKey: CryptoKey, derivedKeyAlgorithm: owned<AesKeyGenParams | HmacKeyGenParams>, extractable: boolean, usages: owned<string[]>): Task<CryptoKey>;
        wrapKey(format: string, key: CryptoKey, wrappingKey: CryptoKey, wrapAlgorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | AesKwParams>): Task<uint8[]>;
        unwrapKey(format: string, wrappedKey: owned<uint8[]>, unwrappingKey: CryptoKey, unwrapAlgorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | AesKwParams>, unwrappedKeyAlgorithm: owned<ImportKeyAlgorithm>, extractable: boolean, usages: owned<string[]>): Task<CryptoKey>;
    }
