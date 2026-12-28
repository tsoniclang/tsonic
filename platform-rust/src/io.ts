import { ImplicitlyCopyable } from "lang:capabilities";
import { File } from "std::fs";
import { receive, send, wait } from "./descriptor/calls";

export declare class Endpoint implements ImplicitlyCopyable {
    acquire(): Lease;
}

export declare class Lease {
    descriptor(): int32;
}

export declare function adopt(file: owned<File>): Endpoint;
export declare function file(lease: Lease): borrow<File, lease>;

export function acquire(port: Endpoint): Lease { return port.acquire(); }

export function descriptor(lease: Lease): int32 { return lease.descriptor(); }

export function same(left: Endpoint, right: Endpoint): boolean { return left === right; }

export declare function standard(fd: int32): Endpoint;
export declare function close(port: Endpoint): void;

// The caller owns the temporary lease through the entire transfer.
function readInto(lease: Lease, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    return receive(descriptor(lease), data, position, false);
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.count === 0) return 0;
    return readInto(acquire(port), data, position);
}

function writeFrom(lease: Lease, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return send(descriptor(lease), data, position, false);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return writeFrom(acquire(port), data, position);
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.count === 0 || writing.count !== ports.count) throw new Error("Invalid poll set");
    let leases: Lease[] = [];
    leases.reserve(ports.count);
    for (const port of ports) leases.add(acquire(port));
    return wait(leases.slice(0), descriptor, writing, milliseconds);
}
