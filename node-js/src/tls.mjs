export { observeSource as observeSocket } from "./events/transport.mjs";
export { observeSource as observeServer } from "./events/transport.mjs";
import {
    createServer as nodeCreateServer,
    connect as nodeConnect,
    createSecureContext as nodeCreateSecureContext,
    checkServerIdentity as nodeCheckServerIdentity,
    getCiphers as nodeGetCiphers,
    DEFAULT_MIN_VERSION as nodeDefaultMinVersion,
    DEFAULT_MAX_VERSION as nodeDefaultMaxVersion
} from "tls";
import { Buffer } from "buffer";
import { finishOnce, coded, premature, subscribe } from "./events/transport.mjs";

import { withServerCallbacks, buildServerOptions, buildConnectOptions, buildContextOptions } from "./tls/context.mjs";

export function createServerNode(fields, select, negotiate) {
    return withServerCallbacks(select, negotiate, (sni, alpn) => {
        const options = buildServerOptions(fields, sni, alpn);
        return nodeCreateServer(options);
    });
}

export function connectNode(fields, pfx, alpnProtocols) {
    try {
        return nodeConnect(buildConnectOptions(fields, pfx, alpnProtocols));
    } catch (error) {
        throw coded(error);
    }
}

export function createSecureContextNode(fields, pfx) {
    try {
        return nodeCreateSecureContext(buildContextOptions(fields, pfx));
    } catch (error) {
        throw coded(error);
    }
}

export function waitSecureConnect(socket) {
    return new Promise((resolve, reject) => {
        if (socket.errored) {
            reject(coded(socket.errored));
            return;
        }
        if (socket.destroyed) {
            reject(premature());
            return;
        }
        const finish = finishOnce(resolve, reject, cleanup);
        function cleanup() {
            socket.removeListener("secureConnect", onSecureConnect);
            socket.removeListener("error", onError);
            socket.removeListener("close", onClose);
        }
        function onSecureConnect() { finish(); }
        function onError(error) { finish(coded(error)); }
        function onClose() {
            if (socket.errored) finish(coded(socket.errored));
            else if (socket.authorizationError) finish(coded(socket.authorizationError));
            else finish(premature());
        }
        socket.on("secureConnect", onSecureConnect);
        socket.on("error", onError);
        socket.on("close", onClose);
    });
}

export function setSecureContextNode(server, fields, pfx) {
    try {
        server.setSecureContext(buildContextOptions(fields, pfx));
    } catch (error) {
        throw coded(error);
    }
}

export function setTicketKeysNode(server, keys) {
    server.setTicketKeys(Buffer.from(keys));
}

export function getTicketKeysNode(server) {
    return server.getTicketKeys();
}

export function peerCertificate(socket) {
    const cert = socket.getPeerCertificate();
    if (!cert || !Object.keys(cert).length) return null;
    return {
        subject: JSON.stringify(cert.subject),
        issuer: JSON.stringify(cert.issuer),
        subjectAltName: cert.subjectaltname ?? "",
        validFrom: cert.valid_from,
        validTo: cert.valid_to,
        fingerprint256: cert.fingerprint256
    };
}

export function socketCipherName(socket) {
    return socket.getCipher()?.name ?? null;
}

export function socketProtocol(socket) {
    return socket.getProtocol();
}

export function socketAlpnProtocol(socket) {
    return typeof socket.alpnProtocol === "string" ? socket.alpnProtocol : null;
}

export function socketServername(socket) {
    return typeof socket.servername === "string" ? socket.servername : null;
}

export function socketAuthorized(socket) {
    if (socket.secureConnecting) return null;
    return socket.authorized === true;
}

function parseSubject(text) {
    if (text.startsWith("{")) {
        try {
            return JSON.parse(text);
        } catch {
        }
    }
    if (text.startsWith("CN=")) {
        return { CN: text.slice(3).split(/\n|, /)[0] };
    }
    return { CN: text };
}

export function checkServerIdentityNative(hostname, fields) {
    const { subject, issuer, subjectAltName, validFrom, validTo, fingerprint256 } = fields;
    try {
        const cert = {
            subject: parseSubject(subject),
            issuer: parseSubject(issuer),
            subjectaltname: subjectAltName,
            valid_from: validFrom,
            valid_to: validTo,
            fingerprint256: fingerprint256
        };
        const error = nodeCheckServerIdentity(hostname, cert);
        if (error === null || error === undefined) return null;
        return coded(error).message;
    } catch (error) {
        return coded(error).message;
    }
}

export function defaultMinVersion() { return nodeDefaultMinVersion; }
export function defaultMaxVersion() { return nodeDefaultMaxVersion; }

export function getCiphersNative() {
    return nodeGetCiphers();
}

export function guardServer(server) {
    server.on("error", () => {});
    server.on("tlsClientError", (error, socket) => {
        if (socket !== null && socket !== undefined && !socket.destroyed) {
            socket.destroy();
        }
        try {
            server.emit("error", coded(error));
        } catch {
        }
    });
}

export function guardSecureConnections(server) {
    server.on("secureConnection", (socket) => {
        if (server.listenerCount("secureConnection") === 1) {
            socket.destroy();
        }
    });
}

export function onSecureConnection(server, sink) {
    return subscribe(server, "secureConnection", sink);
}

export {
    socketStream as tlsStream,
    waitListening,
    closeServer,
    getConnectionsNative,
    serverAddressFields,
    socketRemoteFields,
    socketLocalFields,
    socketIsConnected,
    socketIsDestroyed,
    socketBytesRead,
    socketBytesWritten,
    finishedSocket,
    onServerListening,
    onServerError,
    onServerClose,
    onSocketTimeout,
    onSocketDrain,
    onSocketError,
    onSocketClose,
    emitServerError,
    emitSocketError,
    destroySocket
} from "./net.mjs";

export class SecureContext {
    constructor(handle) {
        return handle;
    }
}
