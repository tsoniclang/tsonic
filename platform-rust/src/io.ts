import { File } from "std::fs";
import { SignalSource } from "./process/signals";
import { receive, send, wait } from "./descriptor/calls";

export declare class Endpoint implements ImplicitlyCopyable {
    constructor(file: owned<File | SignalSource>);
    acquire(): Lease;
}

export declare class Lease {
    file(): borrow<File, this>;
    descriptor(): int32;
}

export declare function standard(fd: int32): Endpoint;
export declare function close(port: Endpoint): void;
export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;

// The caller owns the temporary lease through the entire transfer.
function readInto(lease: Lease, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    return receive(lease.descriptor(), data, position, false);
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.count === 0) return 0;
    return readInto(port.acquire(), data, position);
}

function writeFrom(lease: Lease, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return send(lease.descriptor(), data, position, false);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return writeFrom(port.acquire(), data, position);
}

function numberOf(lease: Lease): int32 { return lease.descriptor(); }

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.count === 0 || writing.count !== ports.count) throw new Error("Invalid poll set");
    let leases: Lease[] = [];
    leases.reserve(ports.count);
    for (const port of ports) leases.add(port.acquire());
    return wait(leases.slice(0), numberOf, writing, milliseconds);
}
