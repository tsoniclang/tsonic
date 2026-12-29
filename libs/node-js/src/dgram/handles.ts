import type { Socket as NodeDgramSocket } from "dgram";

export class SocketHandle {
    readonly socket: NodeDgramSocket;

    constructor(socket: NodeDgramSocket) {
        this.socket = socket;
    }
}
