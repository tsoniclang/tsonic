import { unsafe } from "lang:unsafe";
import { zeroed } from "std::mem";
import { Error as IoError } from "std::io";
import {
    read as readFd,
    write as writeFd,
    pread,
    pwrite,
    poll,
    pollfd,
    POLLIN,
    POLLOUT,
    EINTR,
    EAGAIN,
    EWOULDBLOCK,
} from "libc";
import { now } from "../clock";
import { linux } from "../system/host";

function retryable(error: IoError): boolean {
    const code = error.raw_os_error();
    return code !== null && (code === EAGAIN || code === EWOULDBLOCK);
}

// Each slice is initialized, disjoint from any writer and valid for
// exactly count bytes. No address is retained after the call.
export function receive(fd: int32, bytes: mut<Slice<uint8>>, position: int64 | null, retry: boolean): uint32 | null {
    if (bytes.len() === 0) {
        return 0;
    }
    const count = uint64(bytes.len());
    const used =
        position === null ? unsafe(() => readFd(fd, bytes, count)) : unsafe(() => pread(fd, bytes, count, position));
    if (used < 0) {
        const error = IoError.last_os_error();
        if (retry && retryable(error)) {
            return null;
        }
        throw move(error);
    }
    return uint32(used);
}

export function send(fd: int32, data: Slice<uint8>, position: int64 | null, retry: boolean): uint32 | null {
    if (retry && data.len() === 0) {
        return 0;
    }
    const count = uint64(data.len());
    const used =
        position === null ? unsafe(() => writeFd(fd, data, count)) : unsafe(() => pwrite(fd, data, count, position));
    if (used < 0) {
        const error = IoError.last_os_error();
        if (retry && retryable(error)) {
            return null;
        }
        throw move(error);
    }
    return uint32(used);
}

function deadline(milliseconds: int32): int64 {
    const start = now(false);
    const duration = int64(milliseconds) * 1000000;
    if (start > 9223372036854775807 - duration) {
        return 9223372036854775807;
    }
    return start + duration;
}

function remaining(end: int64): int32 {
    const current = now(false);
    if (current >= end) {
        return 0;
    }
    const left = end - current;
    return int32(1 + (left - 1) / 1000000);
}

export function wait<T>(
    items: Slice<T>,
    numberOf: (item: T) => int32,
    writing: Slice<boolean>,
    milliseconds: int32,
): uint32[] {
    let rows: pollfd[] = [];
    rows.reserve(items.len());
    for (let i: uint32 = 0; i < items.len(); i += 1) {
        const fd = numberOf(items[i]);
        if (fd < 0) {
            throw new Error("Invalid descriptor");
        }
        // pollfd consists only of integers. Start with every event clear.
        let row = unsafe(() => zeroed<pollfd>());
        row.fd = fd;
        row.events = writing[i] ? POLLOUT : POLLIN;
        rows.push(row);
    }
    const end: int64 = milliseconds > 0 ? deadline(milliseconds) : 0;
    let timeout = milliseconds;
    const count = rows.len();
    while (true) {
        // poll receives exactly count initialized rows. Only revents changes.
        let result: int32;
        if (linux()) {
            result = unsafe(() => poll(rows.slice(0), uint64(count), timeout));
        } else {
            result = unsafe(() => poll(rows.slice(0), count, timeout));
        }
        if (result >= 0) {
            break;
        }
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null || code !== EINTR) {
            throw move(error);
        }
        if (milliseconds > 0) {
            timeout = remaining(end);
        }
    }
    let indices: uint32[] = [];
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        if (rows[i].revents !== 0) {
            indices.push(i);
        }
    }
    return move(indices);
}
