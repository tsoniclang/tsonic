import { subscribeFailure, trackCompletion } from "../events/transport.mjs";
export { observeSource as observeSocket } from "../events/transport.mjs";
export { observeSource as observeServer } from "../events/transport.mjs";
import { finishOnce, coded, premature, writeFailure, subscribe } from "../events/transport.mjs";
import { createServer as nodeCreateServer, connect as nodeConnect } from "net";
export { waitCompletion as finishedSocket } from "../events/transport.mjs";

export function createServerNode(allowHalfOpen, pauseOnConnect, keepAlive, keepAliveInitialDelay) {
    const options = {};
    if (allowHalfOpen !== null) options.allowHalfOpen = allowHalfOpen;
    if (pauseOnConnect !== null) options.pauseOnConnect = pauseOnConnect;
    if (keepAlive !== null) options.keepAlive = keepAlive;
    if (keepAliveInitialDelay !== null) options.keepAliveInitialDelay = keepAliveInitialDelay;
    return nodeCreateServer(options);
}

function connectOptions(fields) {
    const { host, port, localAddress, localPort, family, autoSelectFamily, autoSelectFamilyAttemptTimeout } = fields;
    const options = { host: host, port: port };
    if (localAddress !== null) {
        options.localAddress = localAddress;
    }
    if (localPort !== null) {
        options.localPort = localPort;
    }
    if (family !== null) {
        options.family = family;
    }
    if (autoSelectFamily !== null) {
        options.autoSelectFamily = autoSelectFamily;
    }
    if (autoSelectFamilyAttemptTimeout !== null) {
        options.autoSelectFamilyAttemptTimeout = autoSelectFamilyAttemptTimeout;
    }
    return options;
}

export function connectNode(fields) {
    try {
        return nodeConnect(connectOptions(fields));
    } catch (error) {
        throw coded(error);
    }
}

export function connectPathNode(path) {
    return nodeConnect({ path });
}

export function connectSocketNode(socket, fields) {
    try {
        socket.connect(connectOptions(fields));
        trackCompletion(socket);
    } catch (error) {
        throw coded(error);
    }
}

export function connectSocketPathNode(socket, path) {
    socket.connect({ path });
    trackCompletion(socket);
}

export function waitConnect(socket) {
    return new Promise((resolve, reject) => {
        if (socket.errored) {
            reject(coded(socket.errored));
            return;
        }
        if (socket.destroyed) {
            reject(premature());
            return;
        }
        if (!socket.connecting && socket.readyState === "open") {
            resolve();
            return;
        }
        const finish = finishOnce(resolve, reject, cleanup);
        function cleanup() {
            socket.removeListener("connect", onConnect);
            socket.removeListener("error", onError);
            socket.removeListener("close", onClose);
        }
        function onConnect() {
            finish();
        }
        function onError(error) {
            finish(coded(error));
        }
        function onClose() {
            if (socket.errored) {
                finish(coded(socket.errored));
            } else {
                finish(premature());
            }
        }
        socket.on("connect", onConnect);
        socket.on("error", onError);
        socket.on("close", onClose);
    });
}

export function waitListening(server) {
    return new Promise((resolve, reject) => {
        const finish = finishOnce(resolve, reject, cleanup);
        function cleanup() {
            server.removeListener("listening", onListening);
            server.removeListener("error", onError);
            server.removeListener("close", onClose);
        }
        function onListening() {
            finish();
        }
        function onError(error) {
            finish(coded(error));
        }
        function onClose() {
            finish(premature());
        }
        server.on("listening", onListening);
        server.on("error", onError);
        server.on("close", onClose);
    });
}

export function listenServer(server, port, host) {
    try {
        if (host === null) server.listen(port);
        else server.listen(port, host);
    } catch (error) {
        return Promise.reject(coded(error));
    }
    return waitListening(server);
}

export function closeServer(server) {
    return new Promise(resolve => server.close(() => resolve()));
}

export function getConnectionsNative(server) {
    return new Promise((resolve, reject) => {
        server.getConnections((error, count) => {
            if (error) reject(coded(error));
            else resolve(count);
        });
    });
}

export function serverMaxConnections(server) {
    return server.maxConnections ?? 0;
}

export function setServerMaxConnections(server, value) {
    server.maxConnections = value;
}

export function serverAddressFields(server) {
    const address = server.address();
    return typeof address === "string" ? { address, family: "", port: 0 } : address;
}

export function socketRemoteFields(socket) {
    const address = socket.remoteAddress;
    if (address === undefined) return null;
    return { address, family: socket.remoteFamily, port: socket.remotePort };
}

export function socketLocalFields(socket) {
    const address = socket.localAddress;
    if (address === undefined) return null;
    return { address, family: socket.localFamily, port: socket.localPort };
}

export function socketIsConnected(socket) {
    return !socket.destroyed && !socket.connecting && socket.readyState !== "opening" && socket.readyState !== "closed";
}
export function socketIsDestroyed(socket) { return socket.destroyed === true; }
export function socketBytesRead(socket) { return socket.bytesRead; }
export function socketBytesWritten(socket) { return socket.bytesWritten; }

export function socketStream(socket) {
    trackCompletion(socket);
    return socket;
}

function writeChunk(socket, chunk) {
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
            socket.removeListener("error", onError);
            socket.removeListener("close", onClose);
        }
        function onError(error) {
            finish(coded(error));
        }
        function onClose() {
            if (socket.errored) {
                finish(coded(socket.errored));
            } else {
                finish(premature());
            }
        }
        socket.on("error", onError);
        socket.on("close", onClose);
        socket.write(chunk, error => {
            void chunk;
            if (error) finish(writeFailure(socket, error));
            else finish();
        });
    });
}

export function writeSocketBytes(socket, data) { return writeChunk(socket, data); }
export function writeSocketString(socket, data) { return writeChunk(socket, data); }

export function endSocket(socket) {
    return new Promise((resolve, reject) => {
        if (socket.errored) {
            reject(coded(socket.errored));
            return;
        }
        if (socket.destroyed) {
            reject(premature());
            return;
        }
        if (socket.writableFinished) {
            resolve();
            return;
        }
        const finish = finishOnce(resolve, reject, cleanup);
        function cleanup() {
            socket.removeListener("finish", onFinish);
            socket.removeListener("error", onError);
            socket.removeListener("close", onClose);
        }
        function onFinish() {
            finish();
        }
        function onError(error) {
            finish(coded(error));
        }
        function onClose() {
            if (socket.errored) {
                finish(coded(socket.errored));
            } else if (socket.writableFinished) {
                finish();
            } else {
                finish(premature());
            }
        }
        socket.on("finish", onFinish);
        socket.on("error", onError);
        socket.on("close", onClose);
        if (!socket.writableEnded) socket.end();
    });
}

export function onConnection(server, sink) {
    return subscribe(server, "connection", sink);
}

export function onServerListening(server, sink) {
    return subscribe(server, "listening", sink);
}

export function onServerError(server, sink) {
    return subscribeFailure(server, sink);
}

export function onServerClose(server, sink) {
    return subscribe(server, "close", sink);
}

export function onSocketConnect(socket, sink) {
    return subscribe(socket, "connect", sink);
}

export function onSocketClose(socket, sink) {
    return subscribe(socket, "close", sink, (call, hadError) => call(hadError === true));
}

export function onSocketError(socket, sink) {
    return subscribeFailure(socket, sink);
}

export function onSocketTimeout(socket, sink) {
    return subscribe(socket, "timeout", sink);
}

export function onSocketDrain(socket, sink) {
    return subscribe(socket, "drain", sink);
}

export function guardServer(server) { server.on("error", () => {}); }
export function guardConnections(server) {
    server.on("connection", (socket) => {
        if (server.listenerCount("connection") === 1) socket.destroy();
    });
}

export function emitServerError(server, error) { server.emit("error", coded(error)); }
export function emitSocketError(socket, error) { socket.emit("error", coded(error)); }
export function destroySocket(socket) {
    if (!socket.destroyed) socket.destroy();
}
export function resetSocket(socket) {
    try { socket.resetAndDestroy(); }
    catch (error) { throw coded(error); }
}
