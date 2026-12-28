import { blocking } from "common:tasks/blocking";
import { CopyPolicy, DirectoryPage } from "common:fs/types";
import * as fs from "../fs";

export function statNumbersTask(path: string, follow: boolean): Task<int64[4]> {
    return blocking({ path, follow }, request => fs.statNumbers(request.path, request.follow));
}

export function statOptionalTask(path: string, follow: boolean, required: boolean): Task<int64[4] | null> {
    return blocking({ path, follow, required }, request =>
        fs.statOptional(request.path, request.follow, request.required));
}

export function readBytesTask(path: string): Task<uint8[]> {
    return blocking(path, name => fs.readBytes(name));
}

export function writeBytesTask(path: string, data: owned<uint8[]>, append: boolean): Task<void> {
    return blocking({ path, data: move(data), append }, request =>
        fs.writeBytes(request.path, request.data, request.append));
}

export function writeTextTask(path: string, data: string, append: boolean): Task<void> {
    return blocking({ path, data, append }, request =>
        fs.writeText(request.path, request.data, request.append));
}

export function cpNative(from: string, to: string, policy: owned<CopyPolicy>): Task<void> {
    return blocking({ from, to, policy: move(policy) }, request => {
        const { from: source, to: target, policy: options } = move(request);
        fs.cpNative(source, target, move(options));
    });
}

export function copyContentsTask(source: string, target: string): Task<void> {
    return blocking({ source, target }, request => fs.copyContents(request.source, request.target));
}

export function makeFolderTask(path: string, parents: boolean): Task<string | null> {
    return blocking({ path, parents }, request => fs.makeFolder(request.path, request.parents));
}

export function makeTemporaryTask(prefix: string): Task<string> {
    return blocking(prefix, name => fs.makeTemporary(name));
}

export function listFolderTask(path: string): Task<string[]> {
    return blocking(path, name => fs.listFolder(name));
}

export function renameEntryTask(source: string, target: string): Task<void> {
    return blocking({ source, target }, request => fs.rename(request.source, request.target));
}

export function makeLinkTask(target: string, path: string): Task<void> {
    return blocking({ target, path }, request => fs.makeLink(request.target, request.path));
}

export function removeFileTask(path: string): Task<void> {
    return blocking(path, name => fs.removeFile(name));
}

export function removeEntryTask(path: string, force: boolean, recursive: boolean): Task<void> {
    return blocking({ path, force, recursive }, request =>
        fs.removeEntry(request.path, request.force, request.recursive));
}

export function changeModeTask(path: string, mode: uint32): Task<void> {
    return blocking({ path, mode }, request => fs.changeMode(request.path, request.mode));
}

export function changeOwnerTask(path: string, uid: int32, gid: int32, follow: boolean): Task<void> {
    return blocking({ path, uid, gid, follow }, request =>
        fs.changeOwner(request.path, request.uid, request.gid, request.follow));
}

export function makeHardLinkTask(path: string, destination: string): Task<void> {
    return blocking({ path, destination }, request => fs.makeHardLink(request.path, request.destination));
}

export function readLinkTask(path: string): Task<string> {
    return blocking(path, name => fs.readLink(name));
}

export function removeFolderTask(path: string): Task<void> {
    return blocking(path, name => fs.removeFolder(name));
}

export function truncateFileTask(path: string, length: int64): Task<void> {
    return blocking({ path, length }, request => fs.truncateFile(request.path, request.length));
}

export function directoryTask(path: string): Task<DirectoryPage> {
    return blocking(path, name => fs.directoryPage(name));
}
