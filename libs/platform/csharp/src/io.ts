import { Io, Endpoint as NativeEndpoint, Lease as NativeLease } from "./native/Io.cs";
import { attr, native } from "lang:attributes";
import { Unsafe } from "lang:unsafe";
import { Send, Sync } from "lang:capabilities";
import { Copy } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { RandomAccess } from "System.IO";
import { Socket, SocketFlags } from "System.Net.Sockets";
import { readSome, writeSome, readAt, writeAt, waitReady as hostWait } from "./descriptor";

attr(native({ binds: Io.standard, fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function standard(fd: int32): Endpoint;

export type File = Socket | SafeFileHandle;

attr(native({ binds: NativeEndpoint, category: "handle", identity: true }), {
    acquire: native({ fails: true, reenters: false, thread: "any", requires: "nothing" }),
});
export declare class Endpoint implements Copy, Unsafe<Send>, Unsafe<Sync> {
    acquire(): Lease;
}

attr(native({ binds: NativeLease, category: "owner", release: "platform" }), {
    isSocket: native({
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        receiver: { escapes: "no" },
    }),
    descriptor: native({
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        receiver: { escapes: "no" },
    }),
});
export declare class Lease implements Unsafe<Send>, Unsafe<Sync> {
    isSocket(): boolean;
    descriptor(): int32;
}

attr(native({ binds: NativeLease.socket, fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    lease: native({ escapes: "result" }),
});
declare function socketOf(lease: Lease): borrow<Socket, lease>;

attr(native({ binds: NativeLease.file, fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    lease: native({ escapes: "result" }),
});
declare function fileOf(lease: Lease): borrow<SafeFileHandle, lease>;

attr(native({ binds: Io.adoptSocket, fails: false, reenters: false, thread: "any", requires: "nothing" }), {
    resource: native({ keeps: true }),
});
declare function adoptSocket(resource: owned<Socket>): Endpoint;
attr(native({ binds: Io.adoptFile, fails: false, reenters: false, thread: "any", requires: "nothing" }), {
    resource: native({ keeps: true }),
});
declare function adoptFile(resource: owned<SafeFileHandle>): Endpoint;

export function adopt(resource: owned<File>): Endpoint {
    if (is<Socket>(resource)) {
        return adoptSocket(move(resource));
    }
    return adoptFile(move(resource));
}

export function file(lease: Lease): borrow<File, lease> {
    if (lease.isSocket()) {
        return socketOf(lease);
    }
    return fileOf(lease);
}

attr(native({ binds: Io.close, fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function close(port: Endpoint): void;

export function acquire(port: Endpoint): Lease {
    return port.acquire();
}
export function descriptor(lease: Lease): int32 {
    return lease.descriptor();
}
export function same(left: Endpoint, right: Endpoint): boolean {
    return left === right;
}

export function socket(lease: Lease): borrow<Socket, lease> {
    if (!lease.isSocket()) {
        throw new Error("ENOTSOCK: Expected socket");
    }
    return socketOf(lease);
}

export function handle(lease: Lease): borrow<SafeFileHandle, lease> {
    if (lease.isSocket()) {
        throw new Error("ESPIPE: Endpoint has no file position");
    }
    return fileOf(lease);
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.len() === 0) {
        return 0;
    }
    const lease = port.acquire();
    if (position !== null) {
        if (position < 0 || lease.isSocket()) {
            return readAt(lease.descriptor(), data, position);
        }
        return uint32(RandomAccess.Read(handle(lease), data, position));
    }
    if (!lease.isSocket()) {
        return readSome(lease.descriptor(), data);
    }
    // The lease covers the synchronous call. Receive writes only the exclusive initialized slice.
    return uint32(unsafe(() => socket(lease).Receive(data, SocketFlags.None)));
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    if (data.len() === 0) {
        return 0;
    }
    const lease = port.acquire();
    if (position !== null) {
        return writeAt(lease.descriptor(), data, position) ?? 0;
    }
    if (!lease.isSocket()) {
        return writeSome(lease.descriptor(), data) ?? 0;
    }
    // The lease covers the synchronous call. Send reads the slice without retaining it.
    return uint32(unsafe(() => socket(lease).Send(data, SocketFlags.None)));
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.len() === 0 || ports.len() !== writing.len()) {
        throw new Error("EINVAL: Invalid wait set");
    }
    let leases: Lease[] = [];
    leases.reserve(ports.len());
    for (const port of ports) {
        leases.push(port.acquire());
    }
    let descriptors: int32[] = [];
    descriptors.reserve(leases.len());
    for (const item of leases) {
        descriptors.push(item.descriptor());
    }
    return hostWait(descriptors, writing, milliseconds);
}
