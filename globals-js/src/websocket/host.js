import { keep } from "../subscriptions/kept.mjs";
// Owns the JavaScript natives for the standard WebSocket global.

function webSocketClass() {
    const value = globalThis.WebSocket;
    if (typeof value !== "function") {
        throw new Error("ERR_NOT_SUPPORTED: WebSocket is not available on this platform");
    }
    return value;
}

export function nativeWebSocketCreate(url, protocols) {
    const parsed = URL.parse(url);
    if (parsed && (parsed.protocol === "wss:" || parsed.protocol === "https:")) {
        if (parsed.href.includes("#") || parsed.username || parsed.password) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid WebSocket URL or protocol");
        }
        const seen = new Set();
        for (const protocol of protocols) {
            if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(protocol) || seen.has(protocol)) {
                throw new Error("ERR_INVALID_ARG_VALUE: Invalid WebSocket URL or protocol");
            }
            seen.add(protocol);
        }
        throw new Error("ERR_TLS_UNAVAILABLE: TLS is not part of the library");
    }
    const WebSocketClass = webSocketClass();
    try {
        const socket = new WebSocketClass(url, protocols);
        socket.binaryType = "arraybuffer";
        return socket;
    } catch (error) {
        throw new Error("ERR_INVALID_ARG_VALUE: " + error.message);
    }
}

export function nativeWebSocketUrl(socket) {
    return socket.url;
}

export function nativeWebSocketProtocol(socket) {
    return socket.protocol;
}

export function nativeWebSocketExtensions(socket) {
    return socket.extensions;
}

export function nativeWebSocketReadyState(socket) {
    return socket.readyState;
}

export function nativeWebSocketBufferedAmount(socket) {
    return String(socket.bufferedAmount);
}

export function nativeWebSocketSendText(socket, text) {
    socket.send(text);
}

export function nativeWebSocketSendBytes(socket, bytes) {
    socket.send(bytes);
}

export function nativeWebSocketClose(socket) {
    socket.close();
}

export function nativeWebSocketCloseWithCode(socket, code, reason) {
    socket.close(code, reason);
}

function detach(token) {
    token.socket.removeEventListener(token.eventName, token.handler);
    token.handler = null;
    token.socket = null;
}

function addListener(socket, eventName, listener, deliver) {
    const token = { socket, eventName, handler: null, call: keep(listener) };
    token.handler = event => {
        const once = eventName === "open" || eventName === "close";
        if (once) detach(token);
        try {
            deliver(token.call, event);
        } finally {
            if (once) token.call.end();
        }
    };
    socket.addEventListener(eventName, token.handler);
    return token;
}

export function nativeWebSocketOnOpen(socket, listener) {
    return addListener(socket, "open", listener, call => call());
}

export function nativeWebSocketOnMessage(socket, listener) {
    return addListener(socket, "message", listener, (call, { data }) => {
        if (typeof data === "string") call(true, data, new Uint8Array(0));
        else call(false, "", new Uint8Array(data));
    });
}

export function nativeWebSocketOnError(socket, listener) {
    return addListener(socket, "error", listener, (call, event) => {
        call(event.error?.message || event.message || "WebSocket error");
    });
}

export function nativeWebSocketOnClose(socket, listener) {
    return addListener(socket, "close", listener, (call, event) => {
        call(event.code, event.reason, event.wasClean);
    });
}

export function nativeWebSocketRemove(token) {
    if (token.socket !== null) detach(token);
    token.call.end();
}
