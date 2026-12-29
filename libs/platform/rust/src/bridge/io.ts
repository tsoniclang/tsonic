import {
    Endpoint,
    Lease,
    standard as stream,
    close as retire,
    acquire as hold,
    descriptor as numberOf,
    read as readPort,
    write as writePort,
    waitReady as poll,
} from "../io";

export { Endpoint, Lease } from "../io";

export function standard(fd: int32): Endpoint {
    return stream(fd);
}

export function close(port: Endpoint): void {
    retire(port);
}

export function acquire(port: Endpoint): Lease {
    return hold(port);
}

export function descriptor(lease: Lease): int32 {
    return numberOf(lease);
}

export function release(lease: Lease): void {
    // The resource table drops its removed owner after this read call.
}

export function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null {
    return readPort(port, data, position);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return writePort(port, data, position);
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    return poll(ports, writing, milliseconds);
}
