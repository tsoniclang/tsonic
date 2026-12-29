import { subscribeFailure } from "../events/transport.mjs";
export { observeSource as observeServer } from "../events/transport.mjs";
import { createServer as nodeCreateServer, connect as nodeConnect } from "http2";
import { finishOnce, coded, premature, subscribe } from "../events/transport.mjs";
import { headersToArrays } from "../http/base-native.mjs";

export { emitServerError, closeServer, listenServer, serverAddressFields } from "../net/host.js";

function configure(options, settings, peerMaxConcurrentStreams) {
    if (settings !== null) {
        options.settings = {};
        for (const [name, value] of Object.entries(settings)) {
            if (value !== null) {
                options.settings[name] = value;
            }
        }
    }
    if (peerMaxConcurrentStreams !== null) {
        options.peerMaxConcurrentStreams = peerMaxConcurrentStreams;
    }
    return options;
}

export function createServerNode(settings, peers) {
    return nodeCreateServer(configure({}, settings, peers));
}

export function connectNode(authority, settings, peers) {
    try {
        const url = new URL(authority);
        if (url.protocol === "https:" || url.protocol === "wss:") {
            throw new Error("ERR_TLS_UNAVAILABLE: TLS is not part of the library");
        }
        if (url.protocol !== "http:") {
            throw new Error("ERR_INVALID_PROTOCOL: HTTP/2 requires HTTP");
        }
        return nodeConnect(url, configure({}, settings, peers));
    } catch (error) {
        throw coded(error);
    }
}

export function waitConnectSession(session) {
    return new Promise((resolve, reject) => {
        if (session.destroyed) {
            reject(premature());
            return;
        }
        let connected = session.connecting === false;
        let settingsReceived = false;
        const finish = finishOnce(resolve, reject, cleanup);
        function cleanup() {
            session.removeListener("connect", onConnect);
            session.removeListener("remoteSettings", onRemoteSettings);
            session.removeListener("error", onError);
            session.removeListener("close", onClose);
        }
        function check() {
            if (connected && settingsReceived) {
                finish();
            }
        }
        function onConnect() {
            connected = true;
            check();
        }
        function onRemoteSettings() {
            settingsReceived = true;
            check();
        }
        function onError(error) {
            finish(coded(error));
        }
        function onClose() {
            finish(premature());
        }
        session.on("connect", onConnect);
        session.on("remoteSettings", onRemoteSettings);
        session.on("error", onError);
        session.on("close", onClose);
        check();
    });
}

export function guardServer(server) {
    server.on("error", () => {});
    server.on("stream", stream => {
        if (server.listenerCount("stream") === 1) {
            stream.close();
        }
    });
}

export function onSession(server, sink) {
    return subscribe(server, "session", sink);
}
export function onServerStream(server, sink) {
    return subscribe(server, "stream", sink, (call, stream, headers) => call(stream, headersToArrays(headers)));
}
export function onServerSessionError(server, sink) {
    return subscribe(server, "sessionError", sink, (call, error) => call(coded(error)));
}
export function onServerError(server, sink) {
    return subscribeFailure(server, sink);
}
export function onServerTimeout(server, sink) {
    return subscribe(server, "timeout", sink);
}
export function onServerListening(server, sink) {
    return subscribe(server, "listening", sink);
}
export function onServerClose(server, sink) {
    return subscribe(server, "close", sink);
}
