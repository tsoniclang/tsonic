import { subscribeFailure } from "../events/transport.mjs";
export { observeSource as observeSocket } from "../events/transport.mjs";
import { coded, subscribe } from "../events/transport.mjs";
import { createSocket as nodeCreateSocket } from "dgram";

export function createSocketNative(family, reuseAddr, ipv6Only, recvBufferSize, sendBufferSize) {
    const options = { type: family };
    if (reuseAddr !== null) {
        options.reuseAddr = reuseAddr;
    }
    if (ipv6Only !== null) {
        options.ipv6Only = ipv6Only;
    }
    if (recvBufferSize !== null) {
        options.recvBufferSize = recvBufferSize;
    }
    if (sendBufferSize !== null) {
        options.sendBufferSize = sendBufferSize;
    }
    const socket = nodeCreateSocket(options);
    socket.on("error", () => {});
    return socket;
}

export function setTTLNative(socket, ttl, multicast) {
    try {
        if (multicast) {
            socket.setMulticastTTL(ttl);
        } else {
            socket.setTTL(ttl);
        }
    } catch (error) {
        throw coded(error);
    }
}

export function setFlagNative(socket, enabled, broadcast) {
    try {
        if (broadcast) {
            socket.setBroadcast(enabled);
        } else {
            socket.setMulticastLoopback(enabled);
        }
    } catch (error) {
        throw coded(error);
    }
}

export function membershipNative(socket, group, local, add) {
    try {
        if (add) {
            socket.addMembership(group, local ?? undefined);
        } else {
            socket.dropMembership(group, local ?? undefined);
        }
    } catch (error) {
        throw coded(error);
    }
}

function waitFor(socket, event, start) {
    return new Promise((resolve, reject) => {
        function finish(error) {
            socket.off(event, ready);
            socket.off("error", failed);
            socket.off("close", closed);
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        }
        function ready() {
            finish();
        }
        function failed(error) {
            finish(coded(error));
        }
        function closed() {
            finish(new Error("ERR_SOCKET_DGRAM_NOT_RUNNING: Not running"));
        }
        socket.on(event, ready);
        socket.on("error", failed);
        socket.on("close", closed);
        try {
            start();
        } catch (error) {
            failed(error);
        }
    });
}

export function bindNative(socket, port, address) {
    return waitFor(socket, "listening", () => {
        if (address === null) {
            socket.bind(port);
        } else {
            socket.bind(port, address);
        }
    });
}

export function closeSocket(socket) {
    return new Promise((resolve, reject) => {
        try {
            socket.close(() => resolve());
        } catch (error) {
            reject(coded(error));
        }
    });
}

export function sendNative(socket, message, port, address) {
    return new Promise((resolve, reject) => {
        function done(error, bytes) {
            if (error) {
                reject(coded(error));
            } else {
                resolve(bytes);
            }
        }
        try {
            if (port === null) {
                socket.send(message, done);
            } else if (address === null) {
                socket.send(message, port, done);
            } else {
                socket.send(message, port, address, done);
            }
        } catch (error) {
            reject(coded(error));
        }
    });
}

export function connectNative(socket, port, address) {
    return waitFor(socket, "connect", () => {
        if (address === null) {
            socket.connect(port);
        } else {
            socket.connect(port, address);
        }
    });
}

export function disconnectNative(socket) {
    try {
        socket.disconnect();
    } catch (error) {
        throw coded(error);
    }
}

export function boundFields(socket) {
    try {
        return socket.address();
    } catch (error) {
        throw coded(error);
    }
}

export function peerFields(socket) {
    try {
        return socket.remoteAddress();
    } catch (error) {
        throw coded(error);
    }
}

export function onMessageNative(socket, sink) {
    return subscribe(socket, "message", sink, (call, data, info) =>
        call(data, info.address, info.family, info.port, info.size),
    );
}

export function onConnectNative(socket, sink) {
    return subscribe(socket, "connect", sink);
}

export function onListeningNative(socket, sink) {
    return subscribe(socket, "listening", sink);
}

export function onErrorNative(socket, sink) {
    return subscribeFailure(socket, sink);
}

export function onCloseNative(socket, sink) {
    return subscribe(socket, "close", sink);
}

export function emitSocketError(socket, error) {
    socket.emit("error", coded(error));
}
