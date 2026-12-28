import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { RandomAccess } from "System.IO";
import { Socket, SocketFlags } from "System.Net.Sockets";
import { selectSockets } from "./network/select";
import { read as hostRead, write as hostWrite, waitReady as hostWait } from "service:io";

export declare function standard(fd: int32): Endpoint;

type Resource = Socket | SafeFileHandle;

export declare class Endpoint implements ImplicitlyCopyable {
    constructor(resource: owned<Resource>);
    acquire(): Lease;
}

export declare class Lease {
    file(): borrow<Resource, this>;
    descriptor(): int32;
}

export declare function close(port: Endpoint): void;

export function socket(lease: Lease): borrow<Socket, lease> {
    const resource: borrow<Resource> = lease.file();
    if (!is<Socket>(resource)) throw new Error("ENOTSOCK: Expected socket");
    return resource;
}

export function file(lease: Lease): borrow<SafeFileHandle, lease> {
    const resource: borrow<Resource> = lease.file();
    if (!is<SafeFileHandle>(resource)) throw new Error("ESPIPE: Endpoint has no file position");
    return resource;
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.count === 0) return 0;
    const lease = port.acquire();
    if (position === null && is<SafeFileHandle>(lease.file())) return hostRead(lease.descriptor(), data, position);
    const size: uint32 = data.count > 2147483647 ? 2147483647 : data.count;
    if (position === null) return uint32(socket(lease).Receive(data.slice(0, size), SocketFlags.None()));
    return uint32(RandomAccess.Read(file(lease), data.slice(0, size), position));
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    const lease = port.acquire();
    if (position === null && is<SafeFileHandle>(lease.file())) return hostWrite(lease.descriptor(), data, position);
    const size: uint32 = data.count > 2147483647 ? 2147483647 : data.count;
    if (size === 0) return 0;
    const part = data.slice(0, size);
    if (position === null) return uint32(socket(lease).Send(part, SocketFlags.None()));
    RandomAccess.Write(file(lease), part, position);
    return size;
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.count === 0 || ports.count !== writing.count) throw new Error("EINVAL: Invalid wait set");
    let leases: Lease[] = [];
    leases.reserve(ports.count);
    for (const port of ports) leases.add(port.acquire());
    let allSockets = true;
    for (const item of leases) {
        if (!is<Socket>(item.file())) allSockets = false;
    }
    if (!allSockets) {
        let descriptors: int32[] = [];
        descriptors.reserve(leases.count);
        for (const item of leases) descriptors.add(item.descriptor());
        return hostWait(descriptors, writing, milliseconds);
    }
    return selectSockets(leases, writing, milliseconds);
}

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;
