// The host follows redirects internally. Request one response at a time so the
// next scheme is known before any I/O to the next origin.
import { createHash } from "node:crypto";

const redirectCodes = new Set([301, 302, 303, 307, 308]);
const bodyFields = ["content-encoding", "content-language", "content-location", "content-type", "content-length"];
const privateFields = ["authorization", "proxy-authorization", "cookie", "cookie2", "host"];

function checkScheme(url) {
    if (url.protocol === "https:" || url.protocol === "wss:") {
        throw new Error("ERR_TLS_UNAVAILABLE: TLS is not part of the library");
    }
}

function target(response, count) {
    if (!redirectCodes.has(response.status)) return null;
    const location = response.headers.get("location");
    if (location === null) return null;
    if (count >= 20) throw new Error("fetch failed");
    const url = new URL(location, response.url);
    if (url.username || url.password) throw new Error("fetch failed");
    checkScheme(url);
    if (url.protocol !== "http:") throw new Error("fetch failed");
    return url;
}

function nextRequest(previous, url, status, body) {
    const headers = new Headers(previous.headers);
    if (url.origin !== new URL(previous.url).origin) {
        for (const field of privateFields) headers.delete(field);
    }
    let method = previous.method;
    if (((status === 301 || status === 302) && method === "POST") ||
        (status === 303 && method !== "GET" && method !== "HEAD")) {
        method = "GET";
        for (const field of bodyFields) headers.delete(field);
    }
    return new Request(url, {
        method, headers, body: method === "GET" || method === "HEAD" ? null : body,
        mode: previous.mode, credentials: previous.credentials, cache: previous.cache,
        referrer: previous.referrer, referrerPolicy: previous.referrerPolicy, keepalive: previous.keepalive
    });
}

// A digest describes the final representation, never an intermediate 3xx.
async function verify(response, integrity) {
    const digests = new Map();
    for (const entry of integrity.split(/[\t\n\f\r ]+/)) {
        const match = /^(sha256|sha384|sha512)-([a-zA-Z0-9+/_-]+)={0,2}(?:\?.*)?$/.exec(entry);
        if (match === null) continue;
        const [, name, value] = match;
        if (!digests.has(name)) digests.set(name, new Set());
        digests.get(name).add(value.replaceAll("-", "+").replaceAll("_", "/"));
    }
    for (const name of ["sha512", "sha384", "sha256"]) {
        if (!digests.has(name)) continue;
        const bytes = await response.clone().arrayBuffer();
        const actual = createHash(name).update(new Uint8Array(bytes)).digest("base64").replace(/=+$/, "");
        if (!digests.get(name).has(actual)) throw new Error("fetch failed: integrity mismatch");
        return;
    }
}

async function follow(input, signal) {
    let request = input.request;
    const integrity = request.integrity;
    const backup = request.body && input.replayable ? request.clone() : null;
    let bytes = null;
    try {
        for (let count = 0; ; count++) {
            signal.throwIfAborted();
            const response = await fetch(request, { signal, redirect: "manual", integrity: "" });
            let returned = false;
            try {
                const url = target(response, count);
                if (url === null) {
                    if (integrity) await verify(response, integrity);
                    signal.throwIfAborted();
                    returned = true;
                    return { response, redirected: count > 0 };
                }
                if (request.body && response.status !== 303 && !backup) throw new Error("fetch failed");
                if (request.body && response.status !== 303 && bytes === null) bytes = await backup.arrayBuffer();
                request = nextRequest(request, url, response.status, bytes);
            } finally {
                if (!returned) await response.body?.cancel();
            }
        }
    } finally {
        if (backup && !backup.bodyUsed) await backup.body.cancel();
    }
}

export async function fetchPlain(input, signal) {
    signal.throwIfAborted();
    const request = input.request;
    const url = new URL(request.url);
    checkScheme(url);
    if (url.protocol === "http:" && request.redirect === "follow") return await follow(input, signal);
    return { response: await fetch(request, { signal }), redirected: false };
}
