import { metadata, symlink_metadata, Metadata } from "std::fs";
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
