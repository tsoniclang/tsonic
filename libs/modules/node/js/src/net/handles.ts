import { Copy } from "lang:capabilities";
import { uint32From } from "common:numbers/exact";
import type { AddressFields } from "./addresses";
import {
    HostAddressFields_Object,
    HostConnectFields,
    connectNode as jsConnectNode,
    connectSocketNode as jsConnectSocketNode,
    createServerNode as jsCreateServerNode,
    getConnectionsNative as jsGetConnectionsNative,
    serverAddressFields as jsServerAddressFields,
    socketLocalFields as jsSocketLocalFields,
    socketRemoteFields as jsSocketRemoteFields,
} from "./host.js";
import { BlockListHandle as HostBlockListHandle } from "./handles-host.js";
export { ServerHandle, SocketHandle } from "./handles-host.js";
import type { ListenerGroup } from "../events/transport";
import type { Server as NodeServer, Socket as NodeSocket } from "net";

export class BlockListHandle implements Copy {
    private readonly handle: HostBlockListHandle;

    value(): HostBlockListHandle {
        return this.handle;
    }

    constructor() {
        this.handle = new HostBlockListHandle();
    }

    addAddress(address: string, type: string): void {
        this.handle.addAddress(address, type);
    }

    addSubnet(network: string, prefixLength: int32, type: string): void {
        this.handle.addSubnet(network, float64(prefixLength), type);
    }

    addRange(start: string, end: string, type: string): void {
        this.handle.addRange(start, end, type);
    }

    check(address: string, type: string): boolean {
        return this.handle.check(address, type);
    }
}

export function blockRules(handle: BlockListHandle): string[] {
    return handle.value().rules();
}

type ConnectFields = {
    host: string;
    port: uint32;
    localAddress: string | null;
    localPort: uint32 | null;
    family: int32 | null;
    autoSelectFamily: boolean | null;
    autoSelectFamilyAttemptTimeout: uint32 | null;
};

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendConnectFields(item: ConnectFields): HostConnectFields {
    return new HostConnectFields(
        item.host,
        float64(item.port),
        item.localAddress,
        sendUint32OrNull(item.localPort),
        sendInt32OrNull(item.family),
        item.autoSelectFamily,
        sendUint32OrNull(item.autoSelectFamilyAttemptTimeout),
    );
}

function readAddressFields(item: HostAddressFields_Object): AddressFields {
    return {
        address: item.address(),
        family: item.family(),
        port: uint32From(item.port()),
    };
}

function readAddressFieldsOrNull(item: HostAddressFields_Object | null): AddressFields | null {
    if (item === null) {
        return null;
    }
    return readAddressFields(item);
}

export function createServerNode(
    allowHalfOpen: boolean | null,
    pauseOnConnect: boolean | null,
    keepAlive: boolean | null,
    keepAliveInitialDelay: uint32 | null,
): NodeServer {
    return jsCreateServerNode(allowHalfOpen, pauseOnConnect, keepAlive, sendUint32OrNull(keepAliveInitialDelay));
}
export function connectNode(fields: ConnectFields): NodeSocket {
    return jsConnectNode(sendConnectFields(fields));
}

export function connectSocketNode(socket: NodeSocket, fields: ConnectFields): void {
    jsConnectSocketNode(socket, sendConnectFields(fields));
}

export async function getConnectionsNative(server: NodeServer): Task<uint32> {
    const result = await jsGetConnectionsNative(server);
    return uint32From(result);
}

export function setServerMaxConnections(server: NodeServer, value: int32): void {
    server.maxConnections(float64(value));
}
export function serverAddressFields(server: NodeServer): AddressFields | null {
    return readAddressFieldsOrNull(jsServerAddressFields(server));
}
export function socketRemoteFields(socket: NodeSocket): AddressFields | null {
    return readAddressFieldsOrNull(jsSocketRemoteFields(socket));
}
export function socketLocalFields(socket: NodeSocket): AddressFields | null {
    return readAddressFieldsOrNull(jsSocketLocalFields(socket));
}
