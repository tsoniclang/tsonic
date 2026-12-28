import { RawFileDescriptor } from "std.io";
import { Endpoint as ServiceEndpoint, read as serviceRead, write as serviceWrite } from "service:io";
import { readAt, writeAt, writeSome } from "service:descriptor";

type Resource = RawFileDescriptor | ServiceEndpoint;

export declare class Endpoint implements ImplicitlyCopyable {
    constructor(resource: owned<Resource>);
    acquire(): Lease;
}

export declare class Lease {
    file(): borrow<Resource, this>;
    descriptor(): int32;
}

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;

export declare function standard(fd: int32): Endpoint;
export declare function close(port: Endpoint): void;

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    if (data.count === 0) return 0;
    const lease = port.acquire();
    const resource: borrow<Resource> = lease.file();
    if (is<ServiceEndpoint>(resource)) return serviceRead(resource, data, position);
    const fd = lease.descriptor();
    if (position !== null) return readAt(fd, data, position);
    // The registration owns the file or borrows a standard stream. This value closes neither.
    let raw = new RawFileDescriptor(fd);
    return uint32(raw.read_bytes(data));
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    const lease = port.acquire();
    const resource: borrow<Resource> = lease.file();
    if (is<ServiceEndpoint>(resource)) return serviceWrite(resource, data, position);
    const fd = lease.descriptor();
    return position === null ? writeSome(fd, data) : writeAt(fd, data, position);
}

export { waitReady } from "service:io";
