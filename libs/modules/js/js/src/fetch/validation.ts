import { toLowercase } from "common:text";
// Portable fetch validation, media type, slicing and UTF-8 helpers.
import { AbortSignal } from "../abort";
import { TextDecoder } from "../text";

export function checkRedirect(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (value === "follow" || value === "error" || value === "manual") {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported redirect value: " + value);
}

export function checkMode(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (value === "cors" || value === "navigate" || value === "no-cors" || value === "same-origin") {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported mode value: " + value);
}

export function checkCredentials(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (value === "include" || value === "omit" || value === "same-origin") {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported credentials value: " + value);
}

export function checkCache(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (
        value === "default" ||
        value === "force-cache" ||
        value === "no-cache" ||
        value === "no-store" ||
        value === "only-if-cached" ||
        value === "reload"
    ) {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported cache value: " + value);
}

export function checkReferrerPolicy(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (
        value === "" ||
        value === "no-referrer" ||
        value === "no-referrer-when-downgrade" ||
        value === "same-origin" ||
        value === "origin" ||
        value === "strict-origin" ||
        value === "origin-when-cross-origin" ||
        value === "strict-origin-when-cross-origin" ||
        value === "unsafe-url"
    ) {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported referrerPolicy value: " + value);
}

export function checkDuplex(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (value === "half") {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported duplex value: " + value);
}

export function checkPriority(value: string | null): string | null {
    if (value === null) {
        return null;
    }
    if (value === "high" || value === "low" || value === "auto") {
        return value;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Unsupported priority value: " + value);
}

export function normalizeMediaType(type: string): string {
    for (const character of type) {
        const code = character.code;
        if (code < 32 || code > 126) {
            return "";
        }
    }
    return type.toLowercase();
}

export function sliceBounds(size: int64, start: int64, end: int64 | null): { start: int64; end: int64 } {
    let realStart = start < 0 ? size + start : start;
    if (realStart < 0) {
        realStart = 0;
    }
    if (realStart > size) {
        realStart = size;
    }
    let realEnd = size;
    if (end !== null) {
        realEnd = end < 0 ? size + end : end;
        if (realEnd < 0) {
            realEnd = 0;
        }
        if (realEnd > size) {
            realEnd = size;
        }
    }
    if (realEnd < realStart) {
        realEnd = realStart;
    }
    return { start: realStart, end: realEnd };
}

export function decodeUtf8(data: Slice<uint8>): string {
    let decoder = new TextDecoder();
    return decoder.decode(data);
}

export function abortMessage(signal: AbortSignal): string {
    const reason = signal.reason();
    if (reason === null || reason === "") {
        return "AbortError";
    }
    return "AbortError: " + reason;
}

export function linkedSignal(source: AbortSignal | null): AbortSignal {
    let list: AbortSignal[] = [];
    if (source !== null) {
        list.push(source.clone());
    }
    return AbortSignal.any(list);
}
