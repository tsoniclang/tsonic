import { SocketAddress } from "./addresses";
import { BlockListHandle, blockRules } from "./handles";

export class BlockList {
    private handle: BlockListHandle;

    constructor() {
        this.handle = new BlockListHandle();
    }

    addAddress(this: mut<BlockList>, address: string): void {
        this.addAddress(address, "ipv4");
    }

    addAddress(this: mut<BlockList>, address: string, type: string): void {
        this.handle.addAddress(address, type);
    }

    addSubnet(this: mut<BlockList>, network: string, prefixLength: int32): void {
        this.addSubnet(network, prefixLength, "ipv4");
    }

    addSubnet(this: mut<BlockList>, network: string, prefixLength: int32, type: string): void {
        this.handle.addSubnet(network, prefixLength, type);
    }

    addRange(this: mut<BlockList>, start: string, end: string): void {
        this.addRange(start, end, "ipv4");
    }

    addRange(this: mut<BlockList>, start: string, end: string, type: string): void {
        this.handle.addRange(start, end, type);
    }

    check(address: string): boolean {
        return this.check(address, "ipv4");
    }

    check(address: string, type: string): boolean {
        return this.handle.check(address, type);
    }

    check(address: SocketAddress): boolean {
        return this.check(address.address, address.family);
    }

    check(address: SocketAddress, type: string): boolean {
        return this.check(address);
    }

    rules(): string[] {
        return blockRules(this.handle);
    }
}
