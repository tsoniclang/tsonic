import {
    Endpoint as NativeEndpoint,
    Lease as NativeLease,
    adopt as nativeAdopt,
    file as nativeFile,
    standard as nativeStandard,
    close as nativeClose,
    read as nativeRead,
    write as nativeWrite,
} from "./native/io.rs";
import { attr, native } from "lang:attributes";
import { Unsafe } from "lang:unsafe";
import { Send, Sync } from "lang:capabilities";
import { Copy } from "lang:capabilities";
import { File } from "std::fs";
export type { File } from "std::fs";
import { leases as waitLeases } from "./native/descriptor.rs";

attr(native({ binds: NativeEndpoint, category: "handle", identity: true }), {
    acquire: native({ fails: true, reenters: false, thread: "any", requires: "nothing" }),
});
export declare class Endpoint implements Copy, Unsafe<Send>, Unsafe<Sync> {
    acquire(): Lease;
}

attr(native({ binds: NativeLease, category: "owner", release: "platform" }), {
    descriptor: native({
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        receiver: { escapes: "no" },
    }),
});
export declare class Lease implements Unsafe<Send>, Unsafe<Sync> {
    descriptor(): int32;
}

attr(native({ binds: nativeAdopt, fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function adopt(file: owned<File>): Endpoint;
attr(native({ binds: nativeFile, fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    lease: native({ escapes: "result" }),
});
export declare function file(lease: Lease): borrow<File, lease>;

export function fileDescriptor(value: File): int32 {
    return value.as_raw_fd();
}
export function intoDescriptor(value: owned<File>): int32 {
    return move(value).into_raw_fd();
}

export function acquire(port: Endpoint): Lease {
    return port.acquire();
}

export function descriptor(lease: Lease): int32 {
    return lease.descriptor();
}

export function same(left: Endpoint, right: Endpoint): boolean {
    return left === right;
}

attr(native({ binds: nativeStandard, fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function standard(fd: int32): Endpoint;
attr(native({ binds: nativeClose, fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function close(port: Endpoint): void;

attr(native({ binds: nativeRead, fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    lease: native({ escapes: "no" }),
    data: native({ escapes: "no", writes: ["contents", "none"] }),
});
declare function readInto(lease: Lease, data: mut<Slice<uint8>>, position: int64 | null): uint32;

attr(native({ binds: nativeWrite, fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    lease: native({ escapes: "no" }),
    data: native({ escapes: "no" }),
});
declare function writeFrom(lease: Lease, data: Slice<uint8>, position: int64 | null): uint32;

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.len() === 0) {
        return 0;
    }
    return readInto(acquire(port), data, position);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return writeFrom(acquire(port), data, position);
}

attr(native({ binds: waitLeases, thread: "any", fails: true, reenters: false, requires: "nothing" }), {
    items: native({ escapes: "no" }),
    writing: native({ escapes: "no" }),
});
declare function wait(items: Slice<Lease>, writing: Slice<boolean>, milliseconds: int32): uint32[];

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.len() === 0 || writing.len() !== ports.len()) {
        throw new Error("Invalid poll set");
    }
    let leases: Lease[] = [];
    leases.reserve(ports.len());
    for (const port of ports) {
        leases.push(acquire(port));
    }
    return wait(leases.slice(0), writing, milliseconds);
}
