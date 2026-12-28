import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { read as readFd, write as writeFd, pread, pwrite, poll, pollfd, POLLIN, POLLOUT, EINTR } from "libc";
import { now } from "./clock";

export declare class Endpoint implements ImplicitlyCopyable {
    constructor(file: owned<File>);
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

// The caller owns the lease throughout the call, including errno capture.
function readInto(lease: Lease, bytes: mut<Slice<uint8>>, position: int64 | null): uint32 {
    const fd = lease.descriptor();
    const count = uint64(bytes.count);
    const used = position === null
        ? unsafe(() => readFd(fd, bytes, count))
        : unsafe(() => pread(fd, bytes, count, position));
    if (used < 0) throw IoError.last_os_error();
    return uint32(used);
}

export function read(port: Endpoint, count: uint32, position: int64 | null): uint8[] | null {
    const lease = port.acquire();
    let bytes: uint8[] = [];
    bytes.resize(count, 0);
    const used = readInto(lease, bytes.slice(0), position);
    bytes.resize(used, 0);
    return move(bytes);
}

function writeFrom(lease: Lease, data: Slice<uint8>, position: int64 | null): uint32 {
    const fd = lease.descriptor();
    const count = uint64(data.count);
    const used = position === null
        ? unsafe(() => writeFd(fd, data, count))
        : unsafe(() => pwrite(fd, data, count, position));
    if (used < 0) throw IoError.last_os_error();
    return uint32(used);
}

export function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null {
    return writeFrom(port.acquire(), data, position);
}

function deadline(milliseconds: int32): int64 {
    const start = now(false);
    const duration = int64(milliseconds) * 1000000;
    if (start > 9223372036854775807 - duration) return 9223372036854775807;
    return start + duration;
}

function remaining(end: int64): int32 {
    const current = now(false);
    if (current >= end) return 0;
    const left = end - current;
    return int32(1 + (left - 1) / 1000000);
}

function wait(leases: Slice<Lease>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    let rows: pollfd[] = [];
    rows.reserve(leases.count);
    for (let i: uint32 = 0; i < leases.count; i += 1) {
        const fd = leases[i].descriptor();
        const events = writing[i] ? POLLOUT : POLLIN;
        rows.add({ fd, events, revents: 0 });
    }
    const end: int64 = milliseconds > 0 ? deadline(milliseconds) : 0;
    let timeout = milliseconds;
    const count = uint64(rows.count);
    while (true) {
        const result = unsafe(() => poll(rows.slice(0), count, timeout));
        if (result >= 0) break;
        const error = IoError.last_os_error();
        if (error.raw_os_error() !== EINTR) throw move(error);
        if (milliseconds > 0) timeout = remaining(end);
    }
    let indices: uint32[] = [];
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        if (rows[i].revents !== 0) indices.add(i);
    }
    return move(indices);
}

export function waitReady(ports: Slice<Endpoint>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (ports.count === 0 || writing.count !== ports.count) throw new Error("Invalid poll set");
    let leases: Lease[] = [];
    leases.reserve(ports.count);
    for (const port of ports) leases.add(port.acquire());
    return wait(leases.slice(), writing, milliseconds);
}
