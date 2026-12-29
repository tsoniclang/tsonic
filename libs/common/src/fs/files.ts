import {
    accessPath as access,
    changeMode as permissions,
    changeOwner as owner,
    changeTimes as times,
    fileSystemNumbers as capacity,
    readLink as target,
    removeFile as unlink,
    removeFolder as rmdir,
    statNumbers as observe,
} from "platform:fs";
export { copyContents, readBytes, truncateFile, writeBytes } from "./handle";
import { checkPath } from "./validate";
import { validatePairs } from "./times";

export function statNumbers(path: string, follow: boolean): int64[8] {
    checkPath(path);
    return observe(path, follow);
}

export function readLink(path: string): string {
    checkPath(path);
    return target(path);
}

export function removeFile(path: string): void {
    checkPath(path);
    unlink(path);
}

export function removeFolder(path: string): void {
    checkPath(path);
    rmdir(path);
}

export function accessPath(path: string, mode: uint32): void {
    checkPath(path);
    if (mode > 7) {
        throw new Error("ERR_OUT_OF_RANGE: Invalid access mode");
    }
    access(path, mode);
}

export function changeMode(path: string, mode: uint32): void {
    checkPath(path);
    permissions(path, mode);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    checkPath(path);
    owner(path, uid, gid, follow);
}

export function changeTimes(path: string, values: int64[4], follow: boolean): void {
    checkPath(path);
    validatePairs(values);
    times(path, values, follow);
}

export function fileSystemNumbers(path: string): int64[7] {
    checkPath(path);
    return capacity(path);
}
