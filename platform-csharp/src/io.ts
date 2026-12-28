import { attr, native } from "lang:attributes";
import { Unsafe } from "lang:unsafe";
import { Sendable, Shareable } from "lang:capabilities";
import { ImplicitlyCopyable } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { RandomAccess } from "System.IO";
import { Socket, SocketFlags } from "System.Net.Sockets";
import { readSome, writeSome, readAt, writeAt, waitReady as hostWait } from "./descriptor";

attr(native({ runtime: "io.standard", fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function standard(fd: int32): Endpoint;

type Resource = Socket | SafeFileHandle;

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
export declare function adopt(resource: owned<Resource>): Endpoint;
attr(native({ runtime: "io.file", fails: true, reenters: false, thread: "any", requires: "nothing" }), { lease: native({ escapes: "result" }) });
export declare function file(lease: Lease): borrow<Resource, lease>;
attr(native({ runtime: "io.close", fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function close(port: Endpoint): void;

export function acquire(port: Endpoint): Lease { return port.acquire(); }
export function descriptor(lease: Lease): int32 { return lease.descriptor(); }
export function same(left: Endpoint, right: Endpoint): boolean { return left === right; }

export function socket(lease: Lease): borrow<Socket, lease> {
    const resource: borrow<Resource> = file(lease);
    if (!is<Socket>(resource)) throw new Error("ENOTSOCK: Expected socket");
    return resource;
}

export function handle(lease: Lease): borrow<SafeFileHandle, lease> {
    const resource: borrow<Resource> = file(lease);
    if (!is<SafeFileHandle>(resource)) throw new Error("ESPIPE: Endpoint has no file position");
    return resource;
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.count === 0) return 0;
    const lease = port.acquire();
    if (position !== null) {
        if (position < 0 || !is<SafeFileHandle>(file(lease))) return readAt(lease.descriptor(), data, position);
        return uint32(RandomAccess.Read(handle(lease), data, position));
    }
    if (is<SafeFileHandle>(file(lease))) return readSome(lease.descriptor(), data);
    // The lease covers the synchronous call. Receive writes only the exclusive initialized slice.
    return uint32(unsafe(() => socket(lease).Receive(data, SocketFlags.None)));
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    if (data.count === 0) return 0;
    const lease = port.acquire();
    if (position !== null) return writeAt(lease.descriptor(), data, position) ?? 0;
    if (is<SafeFileHandle>(file(lease))) return writeSome(lease.descriptor(), data) ?? 0;
    // The lease covers the synchronous call. Send reads the slice without retaining it.
    return uint32(unsafe(() => socket(lease).Send(data, SocketFlags.None)));
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.count === 0 || ports.count !== writing.count) throw new Error("EINVAL: Invalid wait set");
    let leases: Lease[] = [];
    leases.reserve(ports.count);
    for (const port of ports) leases.add(port.acquire());
    let descriptors: int32[] = [];
    descriptors.reserve(leases.count);
    for (const item of leases) descriptors.add(item.descriptor());
    return hostWait(descriptors, writing, milliseconds);
}
