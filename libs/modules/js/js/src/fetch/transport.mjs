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
    if (!redirectCodes.has(response.status)) {
        return null;
    }
    const location = response.headers.get("location");
    if (location === null) {
        return null;
    }
    if (count >= 20) {
        throw new Error("fetch failed");
    }
    const url = new URL(location, response.url);
    if (url.username || url.password) {
        throw new Error("fetch failed");
    }
    checkScheme(url);
    if (url.protocol !== "http:") {
        throw new Error("fetch failed");
    }
    return url;
}

const policies = new Set([
    "no-referrer",
    "no-referrer-when-downgrade",
    "origin",
    "origin-when-cross-origin",
    "same-origin",
    "strict-origin",
    "strict-origin-when-cross-origin",
    "unsafe-url",
]);

function nextPolicy(current, headers) {
    const tokens = (headers.get("referrer-policy") ?? "").split(",");
    for (const token of tokens) {
        const value = token.trim().toLowerCase();
        if (policies.has(value)) {
            current = value;
        }
    }
    return current;
}

function trustworthy(url) {
    const host = url.hostname;
    return (
        url.protocol === "https:" ||
        host === "[::1]" ||
        /^127\.\d+\.\d+\.\d+$/.test(host) ||
        /(?:^|\.)localhost\.?$/.test(host)
    );
}

// A later redirect may further restrict a referrer, never recover its path.
function referrerFor(request) {
    const policy = request.referrerPolicy || "strict-origin-when-cross-origin";
    if (policy === "no-referrer" || !request.referrer) {
        return "";
    }
    if (request.referrer === "about:client") {
        return request.referrer;
    }
    const source = new URL(request.referrer);
    if (source.origin === "null") {
        return "";
    }
    const target = new URL(request.url);
    const cross = target.origin !== source.origin;
    if (policy === "same-origin" && cross) {
        return "";
    }
    if (
        (policy.startsWith("strict-") || policy === "no-referrer-when-downgrade") &&
        trustworthy(source) &&
        !trustworthy(target)
    ) {
        return "";
    }
    source.username = source.password = source.hash = "";
    if (
        policy === "origin" ||
        policy === "strict-origin" ||
        (cross && policy.endsWith("-when-cross-origin")) ||
        source.href.length > 4096
    ) {
        return source.origin + "/";
    }
    return source.href;
}

function dropsBody(method, status) {
    return (
        ((status === 301 || status === 302) && method === "POST") ||
        (status === 303 && method !== "GET" && method !== "HEAD")
    );
}

function nextRequest(previous, url, response, referrer, body) {
    const headers = new Headers(previous.headers);
    if (url.origin !== new URL(previous.url).origin) {
        for (const field of privateFields) {
            headers.delete(field);
        }
    }
    let method = previous.method;
    if (dropsBody(method, response.status)) {
        method = "GET";
        for (const field of bodyFields) {
            headers.delete(field);
        }
    }
    return new Request(url, {
        method,
        headers,
        body: method === "GET" || method === "HEAD" ? null : body,
        mode: previous.mode,
        credentials: previous.credentials,
        cache: previous.cache,
        referrer,
        referrerPolicy: nextPolicy(previous.referrerPolicy, response.headers),
        keepalive: previous.keepalive,
    });
}

// Cancelling a tee waits for its other reader. That reader can still be
// sending the upload, so initiate cancellation without joining its promise.
function discard(stream, reason) {
    if (stream) {
        void stream.cancel(reason).catch(() => {});
    }
}

async function read(stream, signal, take) {
    if (!stream) {
        return;
    }
    const reader = stream.getReader();
    const abort = () => discard(reader, signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    try {
        signal.throwIfAborted();
        while (true) {
            const { value, done } = await reader.read();
            signal.throwIfAborted();
            if (done) {
                return;
            }
            take(value);
        }
    } catch (error) {
        if (!signal.aborted) {
            discard(reader, error);
        }
        throw error;
    } finally {
        signal.removeEventListener("abort", abort);
        reader.releaseLock();
    }
}

async function replay(backup, signal) {
    const chunks = [];
    await read(backup.body, signal, chunk => chunks.push(chunk));
    return new Blob(chunks);
}

// A digest describes the final representation, never an intermediate 3xx.
async function verify(response, integrity, signal) {
    const digests = new Map();
    for (const entry of integrity.split(/[\t\n\f\r ]+/)) {
        const match = /^(sha256|sha384|sha512)-([a-zA-Z0-9+/_-]+)={0,2}(?:\?.*)?$/.exec(entry);
        if (match === null) {
            continue;
        }
        const [, name, value] = match;
        if (!digests.has(name)) {
            digests.set(name, new Set());
        }
        digests.get(name).add(value.replaceAll("-", "+").replaceAll("_", "/"));
    }
    for (const name of ["sha512", "sha384", "sha256"]) {
        if (!digests.has(name)) {
            continue;
        }
        const hash = createHash(name);
        await read(response.clone().body, signal, bytes => hash.update(bytes));
        const actual = hash.digest("base64").replace(/=+$/, "");
        if (!digests.get(name).has(actual)) {
            throw new Error("fetch failed: integrity mismatch");
        }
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
            const referrer = referrerFor(request);
            // Node rejects no-cors plus manual. Only adapt our internal hop.
            const response = await fetch(request, {
                signal,
                redirect: "manual",
                integrity: "",
                referrer,
                referrerPolicy: request.referrerPolicy,
                mode: request.mode === "no-cors" ? "cors" : request.mode,
            });
            let returned = false;
            try {
                signal.throwIfAborted();
                const url = target(response, count);
                if (url === null) {
                    if (integrity) {
                        await verify(response, integrity, signal);
                    }
                    signal.throwIfAborted();
                    returned = true;
                    return { response, redirected: count > 0 };
                }
                if (request.body && response.status !== 303 && !backup) {
                    throw new Error("fetch failed");
                }
                if (request.body && !dropsBody(request.method, response.status) && bytes === null) {
                    bytes = await replay(backup, signal);
                    signal.throwIfAborted();
                }
                request = nextRequest(request, url, response, referrer, bytes);
            } finally {
                if (!returned) {
                    discard(response.body, signal.reason);
                }
            }
        }
    } finally {
        if (backup && !backup.bodyUsed) {
            discard(backup.body, signal.reason);
        }
    }
}

export async function fetchPlain(input, signal) {
    signal.throwIfAborted();
    const request = input.request;
    const url = new URL(request.url);
    checkScheme(url);
    if (request.mode === "no-cors" && request.redirect !== "follow") {
        throw new Error("fetch failed");
    }
    if (url.protocol === "http:" && request.redirect === "follow") {
        return await follow(input, signal);
    }
    return { response: await fetch(request, { signal }), redirected: false };
}
