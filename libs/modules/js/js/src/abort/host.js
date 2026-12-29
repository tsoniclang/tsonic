import { keep } from "../subscriptions/kept.mjs";
// Owns the JavaScript natives for AbortController, AbortSignal and abort listener tokens.

export function nativeAbortSignalReason(signal) {
    if (!signal.aborted) {
        return null;
    }
    const reason = signal.reason;
    return typeof reason === "string" ? reason : reason.name;
}

export function nativeAbortSignalOnAbort(signal, listener) {
    const token = { signal, handler: null, call: keep(listener) };
    token.handler = () => {
        token.signal = null;
        token.handler = null;
        try {
            token.call();
        } finally {
            token.call.end();
        }
    };
    signal.addEventListener("abort", token.handler, { once: true });
    return token;
}

export function nativeAbortListenerRemove(token) {
    if (token.signal === null) {
        return;
    }
    token.signal.removeEventListener("abort", token.handler);
    token.signal = null;
    token.handler = null;
    token.call.end();
}

export const NativeAbortController = AbortController;
export const NativeAbortSignal = AbortSignal;
