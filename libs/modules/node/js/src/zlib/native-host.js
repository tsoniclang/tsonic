import zlib from "zlib";
import { coded } from "../events/transport.mjs";

function invalidMethod() {
    return new Error("ERR_INVALID_ARG_VALUE: The compression method is not supported");
}

function isZlibMethod(method) {
    return (
        method === "gzip" ||
        method === "gunzip" ||
        method === "deflate" ||
        method === "inflate" ||
        method === "deflateRaw" ||
        method === "inflateRaw" ||
        method === "unzip"
    );
}

function isBrotliMethod(method) {
    return method === "brotliCompress" || method === "brotliDecompress";
}

function isZstdMethod(method) {
    return method === "zstdCompress" || method === "zstdDecompress";
}

function buildZlibOptions(options, hasDictionary, dictionary) {
    const native = {};
    if (options.level !== null) {
        native.level = options.level;
    }
    if (options.strategy !== null) {
        native.strategy = options.strategy;
    }
    if (options.windowBits !== null) {
        native.windowBits = options.windowBits;
    }
    if (options.memLevel !== null) {
        native.memLevel = options.memLevel;
    }
    if (options.chunkSize !== null) {
        native.chunkSize = options.chunkSize;
    }
    if (options.finishFlush !== null) {
        native.finishFlush = options.finishFlush;
    }
    if (options.flush !== null) {
        native.flush = options.flush;
    }
    if (options.maxOutputLength !== null) {
        native.maxOutputLength = Number(options.maxOutputLength);
    }
    if (hasDictionary) {
        native.dictionary = dictionary;
    }
    return native;
}

function buildBrotliOptions(options) {
    const native = {};
    if (options.chunkSize !== null) {
        native.chunkSize = options.chunkSize;
    }
    if (options.maxOutputLength !== null) {
        native.maxOutputLength = Number(options.maxOutputLength);
    }
    const params = {};
    let hasParams = false;
    if (options.quality !== null) {
        params[zlib.constants.BROTLI_PARAM_QUALITY] = options.quality;
        hasParams = true;
    }
    if (options.windowBits !== null) {
        params[zlib.constants.BROTLI_PARAM_LGWIN] = options.windowBits;
        hasParams = true;
    }
    if (options.mode !== null) {
        params[zlib.constants.BROTLI_PARAM_MODE] = options.mode;
        hasParams = true;
    }
    if (hasParams) {
        native.params = params;
    }
    return native;
}

function buildZstdOptions(options) {
    const native = {};
    if (options.chunkSize !== null) {
        native.chunkSize = options.chunkSize;
    }
    if (options.maxOutputLength !== null) {
        native.maxOutputLength = Number(options.maxOutputLength);
    }
    if (options.level !== null) {
        const params = {};
        params[zlib.constants.ZSTD_c_compressionLevel] = options.level;
        native.params = params;
    }
    return native;
}

function buildOptions(method, options, hasDictionary, dictionary) {
    if (isZlibMethod(method)) {
        return buildZlibOptions(options, hasDictionary, dictionary);
    }
    if (isBrotliMethod(method)) {
        return buildBrotliOptions(options);
    }
    if (isZstdMethod(method)) {
        return buildZstdOptions(options);
    }
    throw invalidMethod();
}

// buildOptions checks the closed set of codec names before any property lookup.
export async function compress(method, data, options, hasDictionary, dictionary) {
    try {
        const native = buildOptions(method, options, hasDictionary, dictionary);
        return await new Promise((resolve, reject) => {
            zlib[method](data, native, (error, value) => (error ? reject(error) : resolve(value)));
        });
    } catch (error) {
        throw coded(error);
    }
}

export function compressSync(method, data, options, hasDictionary, dictionary) {
    try {
        const native = buildOptions(method, options, hasDictionary, dictionary);
        return zlib[method + "Sync"](data, native);
    } catch (error) {
        throw coded(error);
    }
}

export function createStream(method, options, hasDictionary, dictionary) {
    try {
        const native = buildOptions(method, options, hasDictionary, dictionary);
        return zlib["create" + method[0].toUpperCase() + method.slice(1)](native);
    } catch (error) {
        throw coded(error);
    }
}
