import { BlockListHandle as HostBlockListHandle, blockRules as jsBlockRules } from "./handles-host.js";
export { ServerHandle, SocketHandle } from "./handles-host.js";
import type { ListenerGroup } from "../events/transport";
import type { Server as NodeServer, Socket as NodeSocket } from "net";

export class BlockListHandle implements ImplicitlyCopyable {
    private readonly handle: HostBlockListHandle;

    value(): HostBlockListHandle { return this.handle; }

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
    return jsBlockRules(handle.value());
}
