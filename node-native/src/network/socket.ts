import {
    socketAccept, socketStart, socketConnected, socketReadable, socketWritable, socketRead, socketWrite,
    NativeSocket
} from "platform:network/socket";
import { NativeAddress } from "./address";

export {
    socketOpen, socketIdle, socketClosed, socketClose, socketBind, socketName, socketListen, socketDisconnect,
    socketEnd, socketDelay, socketReadable, socketWritable, socketReuse, socketOnlyV6, socketNoDelay,
    socketKeepAlive, socketReset, socketSetBuffer, socketGetBuffer, socketTTL, socketFlag, socketMembership,
    packetAddress, packetData, socketReceive, socketSend, NativeSocket, NativePacket
} from "platform:network/socket";

export async function connectTo(sock: NativeSocket, address: NativeAddress): Task<void> {
    if (!socketStart(sock, address)) {
        await socketWritable(sock);
        socketConnected(sock);
    }
}

export async function acceptFrom(listener: NativeSocket): Task<NativeSocket> {
    while (true) {
        const socket = socketAccept(listener);
        if (socket !== null) return socket;
        await socketReadable(listener);
    }
}

export async function readFrom(sock: NativeSocket, count: uint32): Task<uint8[] | null> {
    while (true) {
        const data = socketRead(sock, count, false);
        if (data !== null) {
            if (data.count === 0) return null;
            return move(data);
        }
        await socketReadable(sock);
    }
}

export async function discard(sock: NativeSocket): Task<void> {
    while (true) {
        await socketReadable(sock);
        const data = socketRead(sock, 16384, true);
        if (data !== null && data.count === 0) return;
    }
}

export function writeNow(sock: NativeSocket, bytes: Slice<uint8>, start: uint32): uint32 {
    let offset = start;
    while (offset < bytes.count) {
        const sent = socketWrite(sock, bytes, offset);
        if (sent === 0) break;
        offset += sent;
    }
    return offset;
}

export async function writeTo(sock: NativeSocket, bytes: owned<uint8[]>): Task<void> {
    let offset: uint32 = 0;
    while (offset < bytes.count) {
        offset = writeNow(sock, bytes, offset);
        if (offset < bytes.count) await socketWritable(sock);
    }
}
