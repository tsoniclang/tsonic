import type { Server as NodeServer } from "http";
import type { TLSSocket as NodeTLSSocket } from "tls";
import { emitServerError, observeServer } from "../http/handles";
import { destroySecureSocket } from "./handles";
import { TLSSocket } from "../tls";
import { TLSSocketHandle } from "../tls/handles";

function reportSecureConnectionFailure(server: NodeServer, socket: NodeTLSSocket, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        destroySecureSocket(socket);
    }
}

export function secureConnectionSink(
    server: NodeServer,
    handler: owned<(socket: owned<TLSSocket>) => Task<void>>
): origins<(socket: NodeTLSSocket) => void, handler> {
    const capturedServer = server;
    const callback = move(handler);
    return move((raw: NodeTLSSocket): void => {
        const socket = new TLSSocket(new TLSSocketHandle(raw));
        const failureSocket = raw;
        try {
            const task = callback(move(socket));
            observeServer(capturedServer,
                move(task),
                move((error: Error) => reportSecureConnectionFailure(capturedServer, failureSocket, error))
            );
        } catch (error) {
            reportSecureConnectionFailure(capturedServer, raw, error);
        }
    });
}
