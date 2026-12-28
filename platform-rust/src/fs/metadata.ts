import { Duration, SystemTime, UNIX_EPOCH } from "std::time";
import { File, FileTimes, metadata, symlink_metadata, Metadata } from "std::fs";
import { NotFound } from "common:failure";
import { hostFailure } from "common:host-failure";

export function missing(error: Error): boolean {
    const detail = hostFailure(error);
    return detail !== null && is<NotFound>(detail.kind);
}

export function status(path: string, follow: boolean): Metadata {
    return follow ? metadata(path) : symlink_metadata(path);
}

export function numbers(info: Metadata): int64[8] {
    return [
        int64(info.mode()), int64(info.size()), info.mtime(), info.mtime_nsec(),
        int64(info.dev()), int64(info.ino()), info.atime(), info.atime_nsec()
    ];
}

export function identical(a: Metadata, b: Metadata): boolean {
    return a.dev() === b.dev() && a.ino() === b.ino();
}

function instant(seconds: int64, nanos: int64, now: SystemTime): SystemTime {
    if (seconds === 0 && nanos === -1) return now;
    if (nanos < 0 || nanos >= 1000000000) throw new Error("Unnormalized file timestamp");
    if (seconds >= 0) {
        const positive = UNIX_EPOCH.checked_add(new Duration(uint64(seconds), uint32(nanos)));
        if (positive === null) throw new Error("File timestamp is out of range");
        return move(positive);
    }
    const before = uint64(-(seconds + 1));
    const whole = nanos === 0 ? before + 1 : before;
    const fraction: uint32 = nanos === 0 ? 0 : uint32(1000000000 - nanos);
    const negative = UNIX_EPOCH.checked_sub(new Duration(whole, fraction));
    if (negative === null) throw new Error("File timestamp is out of range");
    return move(negative);
}

export function setTimes(path: string, times: int64[4]): void {
    const now = SystemTime.now();
    const access = instant(times[0], times[1], now);
    const modified = instant(times[2], times[3], now);
    const values = new FileTimes().set_accessed(access).set_modified(modified);
    const file = File.open(path);
    file.set_times(move(values));
}
