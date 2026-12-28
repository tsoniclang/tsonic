import { NativeAddress } from "./address";

export declare class NativeSocket implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativePacket implements ImplicitlyCopyable {
    private constructor();
}

export declare function socketOpen(family: int32, datagram: boolean): NativeSocket;
export declare function socketIdle(sock: NativeSocket): boolean;
export declare function socketClosed(sock: NativeSocket): boolean;
export declare function socketClose(sock: NativeSocket): void;
export declare function socketBind(sock: NativeSocket, address: NativeAddress): void;
export declare function socketName(sock: NativeSocket, peer: boolean): NativeAddress;
export declare function socketListen(sock: NativeSocket, backlog: int32): void;
declare function socketAccept(sock: NativeSocket): NativeSocket | null;
declare function socketStart(sock: NativeSocket, address: NativeAddress): boolean;
declare function socketConnected(sock: NativeSocket): void;
export declare function socketDisconnect(sock: NativeSocket): void;
export declare function socketEnd(sock: NativeSocket, closing: boolean): void;
export declare function socketDelay(milliseconds: uint32): Task<void>;
export declare function socketReadable(sock: NativeSocket): Task<void>;
export declare function socketWritable(sock: NativeSocket): Task<void>;
declare function socketRead(sock: NativeSocket, count: uint32, closing: boolean): uint8[] | null;
declare function socketWrite(sock: NativeSocket, bytes: Slice<uint8>, offset: uint32): uint32;
export declare function socketReuse(sock: NativeSocket, reusePort: boolean): void;
export declare function socketOnlyV6(sock: NativeSocket, enabled: boolean): void;
export declare function socketNoDelay(sock: NativeSocket, enabled: boolean): void;
export declare function socketKeepAlive(sock: NativeSocket, enabled: boolean, milliseconds: uint32): void;
export declare function socketReset(sock: NativeSocket): void;
export declare function socketSetBuffer(sock: NativeSocket, send: boolean, size: uint32): void;
export declare function socketGetBuffer(sock: NativeSocket, send: boolean): uint32;
export declare function socketTTL(sock: NativeSocket, ttl: uint32, multicast: boolean): void;
export declare function socketFlag(sock: NativeSocket, broadcast: boolean, enabled: boolean): void;
export declare function socketMembership(
    sock: NativeSocket, group: NativeAddress, local: owned<NativeAddress | null>, add: boolean
): void;

export declare function packetAddress(packet: NativePacket): NativeAddress;
export declare function packetData(packet: NativePacket): uint8[];
export declare function socketReceive(sock: NativeSocket): NativePacket | null;
export declare function socketSend(sock: NativeSocket, bytes: Slice<uint8>, destination: owned<NativeAddress | null>): boolean;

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
