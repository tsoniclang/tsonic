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

function instant(seconds: float64): SystemTime {
    const delta = Duration.try_from_secs_f64(seconds < 0 ? -seconds : seconds);
    const result = seconds < 0 ? UNIX_EPOCH.checked_sub(delta) : UNIX_EPOCH.checked_add(delta);
    if (result === null) throw new Error("File timestamp is out of range");
    return move(result);
}

export function setTimes(path: string, access: float64, modified: float64): void {
    const values = new FileTimes().set_accessed(instant(access)).set_modified(instant(modified));
    const file = File.open(path);
    file.set_times(move(values));
}
