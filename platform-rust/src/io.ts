import { attr, native } from "lang:attributes";
import { Unsafe } from "lang:unsafe";
import { Sendable, Shareable } from "lang:capabilities";
import { ImplicitlyCopyable } from "lang:capabilities";
import { File } from "std::fs";
import { receive, send, wait } from "./descriptor/calls";

attr(native({ runtime: "io.endpoint", category: "handle", identity: true }), {
    acquire: native({ runtime: "io.acquire", fails: true, reenters: false, thread: "any", requires: "nothing" })
});
export declare class Endpoint implements ImplicitlyCopyable, Unsafe<Sendable>, Unsafe<Shareable> {
    acquire(): Lease;
}

attr(native({ runtime: "io.lease", category: "owner", release: "platform" }), {
    descriptor: native({ runtime: "io.descriptor", fails: false, reenters: false, thread: "any", requires: "nothing", receiver: { escapes: "no" } })
});
export declare class Lease implements Unsafe<Sendable>, Unsafe<Shareable> {
    descriptor(): int32;
}

attr(native({ runtime: "io.adopt", fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function adopt(file: owned<File>): Endpoint;
attr(native({ runtime: "io.file", fails: true, reenters: false, thread: "any", requires: "nothing" }), { lease: native({ escapes: "result" }) });
export declare function file(lease: Lease): borrow<File, lease>;

export function acquire(port: Endpoint): Lease { return port.acquire(); }

export function descriptor(lease: Lease): int32 { return lease.descriptor(); }

export function same(left: Endpoint, right: Endpoint): boolean { return left === right; }

attr(native({ runtime: "io.standard", fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function standard(fd: int32): Endpoint;
attr(native({ runtime: "io.close", fails: true, reenters: false, thread: "any", requires: "nothing" }));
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
