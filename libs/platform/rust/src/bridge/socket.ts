import { Endpoint } from "../io";
import {
    bind as bindSocket,
    connect as connectSocket,
    datagramPeer as selectPeer,
    name as socketName,
    receive as readPacket,
    send as writePacket,
} from "../network/socket";
import { AddressData, PacketData, describe, restore, restorePeer } from "./values";
export type { AddressData, PacketData } from "./values";

export function bind(port: Endpoint, address: AddressData): void {
    bindSocket(port, restore(address));
}

export function connect(port: Endpoint, address: AddressData): boolean {
    return connectSocket(port, restore(address));
}

export function datagramPeer(port: Endpoint, address: AddressData | null): void {
    selectPeer(port, restorePeer(address));
}

export function name(port: Endpoint, peer: boolean): AddressData {
    return describe(socketName(port, peer));
}

export function receive(port: Endpoint, data: mut<Slice<uint8>>): PacketData | null {
    const packet = readPacket(port, data);
    if (packet === null) {
        return null;
    }
    return { source: describe(packet.source), count: packet.count };
}

export function send(port: Endpoint, data: Slice<uint8>, destination: AddressData | null): boolean {
    return writePacket(port, data, restorePeer(destination));
}
