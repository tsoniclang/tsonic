import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { RandomAccess } from "System.IO";
import { Socket, SocketFlags } from "System.Net.Sockets";
import { selectSockets } from "./network/select";
import { Token, read as hostRead, write as hostWrite, waitReady as hostWait } from "./host/io";

export { standard } from "./host/io";

type Resource = Socket | SafeFileHandle | Token;

export declare class Endpoint implements ImplicitlyCopyable {
    constructor(resource: owned<Resource>);
    acquire(): Lease;
}

export declare class Lease {
    file(): borrow<Resource, this>;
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

export function service(lease: Lease): boolean {
    return is<Token>(lease.file());
}

export function read(port: Endpoint, count: uint32, position: int64 | null): uint8[] | null {
    const lease = port.acquire();
    if (service(lease)) return hostRead(port, count, position);
    let bytes: uint8[] = [];
    if (count === 0) return move(bytes);
    const size: uint32 = count > 2147483647 ? 2147483647 : count;
    bytes.resize(size, 0);
    const length = position === null
        ? socket(lease).Receive(bytes, SocketFlags.None())
        : RandomAccess.Read(file(lease), bytes, position);
    bytes.resize(uint32(length), 0);
    return move(bytes);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    const lease = port.acquire();
    if (service(lease)) return hostWrite(port, data, position);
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
    const hosted = service(leases[0]);
    for (const item of leases) {
        if (service(item) !== hosted) throw new Error("EINVAL: Incompatible readiness sources");
    }
    if (hosted) return hostWait(ports, writing, milliseconds);
    return selectSockets(leases, writing, milliseconds);
}

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;
