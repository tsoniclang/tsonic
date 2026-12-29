export type Options = {
    level: int32 | null;
    strategy: int32 | null;
    windowBits: int32 | null;
    memLevel: int32 | null;
    quality: int32 | null;
    mode: int32 | null;
    chunkSize: uint32 | null;
    finishFlush: int32 | null;
    flush: int32 | null;
    maxOutputLength: int64 | null;
};

export function defaults(): Options {
    return {
        level: null,
        strategy: null,
        windowBits: null,
        memLevel: null,
        quality: null,
        mode: null,
        chunkSize: null,
        finishFlush: null,
        flush: null,
        maxOutputLength: null,
    };
}

export type Coding = {
    method: string;
    level: int32;
    windowBits: int32;
    memLevel: int32;
    strategy: int32;
    mode: int32;
};

function checked(value: int32, low: int32, high: int32): int32 {
    if (value < low || value > high) {
        throw new Error(`ERR_OUT_OF_RANGE: Expected a number between ${low} and ${high}`);
    }
    return value;
}

function window(method: string, supplied: int32 | null): int32 {
    const detect = method === "gunzip" || method === "inflate" || method === "unzip";
    if (detect && (supplied === null || supplied === 0)) {
        return 0;
    }
    const bits = checked(supplied ?? 15, method === "gzip" ? 9 : 8, 15);
    return method === "deflateRaw" && bits === 8 ? 9 : bits;
}

export function coding(method: string, source: Options): Coding {
    if (method === "brotliCompress" || method === "brotliDecompress") {
        return {
            method,
            level: checked(source.quality ?? 11, 0, 11),
            windowBits: checked(source.windowBits ?? 22, 10, 24),
            memLevel: 0,
            strategy: 0,
            mode: checked(source.mode ?? 0, 0, 2),
        };
    }
    if (method === "zstdCompress" || method === "zstdDecompress") {
        return {
            method,
            level: checked(source.level ?? 3, -131072, 22),
            windowBits: 0,
            memLevel: 0,
            strategy: 0,
            mode: 0,
        };
    }
    if (
        method !== "gzip" &&
        method !== "gunzip" &&
        method !== "deflate" &&
        method !== "inflate" &&
        method !== "deflateRaw" &&
        method !== "inflateRaw" &&
        method !== "unzip"
    ) {
        throw new Error("ERR_INVALID_ARG_VALUE: The compression method is not supported");
    }
    return {
        method,
        windowBits: window(method, source.windowBits),
        level: checked(source.level ?? -1, -1, 9),
        memLevel: checked(source.memLevel ?? 8, 1, 9),
        strategy: checked(source.strategy ?? 0, 0, 4),
        mode: 0,
    };
}

export class Delivery {
    readonly chunk: uint32;
    readonly maximum: uint32;
    readonly finish: int32;
    readonly flush: int32;

    constructor(source: Options) {
        const chunk = source.chunkSize ?? 16384;
        if (chunk < 64) {
            throw new Error("ERR_OUT_OF_RANGE: The chunk size must be at least 64");
        }
        const maximum = source.maxOutputLength ?? 4294967295;
        if (maximum < 0) {
            throw new Error("ERR_OUT_OF_RANGE: The max output length cannot be negative");
        }
        this.chunk = chunk;
        this.maximum = maximum > 4294967295 ? 4294967295 : uint32(maximum);
        this.finish = checked(source.finishFlush ?? 4, 0, 5);
        this.flush = checked(source.flush ?? 0, 0, 5);
    }
}
