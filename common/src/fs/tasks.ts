import { pooled } from "../threads";
import type { CopyPolicy, DirectoryPage } from "./types";
import {
    accessPath, changeMode, changeOwner, changeTimes, copyContents, fileSystemNumbers, readBytes,
    readLink, removeFile, removeFolder, statNumbers, truncateFile, writeBytes
} from "./files";
import {
    directoryPage, listFolder, makeFolder, makeHardLink, makeLink, makeTemporary, readText,
    removeEntry, renameEntry, statOptional, writeText
} from "./operations";
import { cpNative as copyWithPolicy } from "./tree";

type StatPath = { path: string, follow: boolean };

function runStatNumbers(input: owned<StatPath>): int64[8] {
    return statNumbers(input.path, input.follow);
}

export function statNumbersTask(path: string, follow: boolean): Task<int64[8]> {
    const request: StatPath = { path: path, follow: follow };
    return pooled<int64[8]>(() => runStatNumbers(move(request)));
}

type OptionalPath = { path: string, follow: boolean, required: boolean };

function runStatOptional(input: owned<OptionalPath>): int64[8] | null {
    return statOptional(input.path, input.follow, input.required);
}

export function statOptionalTask(path: string, follow: boolean, required: boolean): Task<int64[8] | null> {
    const request: OptionalPath = { path: path, follow: follow, required: required };
    return pooled<int64[8] | null>(() => runStatOptional(move(request)));
}

function runReadBytes(input: owned<string>): uint8[] {
    return readBytes(input);
}

export function readBytesTask(path: string): Task<uint8[]> {
    return pooled<uint8[]>(() => runReadBytes(path));
}

type ReadText = { path: string, encoding: string };

function runReadText(input: owned<ReadText>): string {
    return readText(input.path, input.encoding);
}

export function readTextTask(path: string, encoding: string): Task<string> {
    const request: ReadText = { path: path, encoding: encoding };
    return pooled<string>(() => runReadText(move(request)));
}

type WriteBytes = { path: string, data: uint8[], append: boolean };

function runWriteBytes(input: owned<WriteBytes>): void {
    writeBytes(input.path, input.data, input.append);
}

export function writeBytesTask(path: string, data: owned<uint8[]>, append: boolean): Task<void> {
    const request: WriteBytes = { path: path, data: move(data), append: append };
    return pooled<void>(() => runWriteBytes(move(request)));
}

type WriteText = { path: string, data: string, append: boolean };

function runWriteText(input: owned<WriteText>): void {
    writeText(input.path, input.data, input.append);
}

export function writeTextTask(path: string, data: string, append: boolean): Task<void> {
    const request: WriteText = { path: path, data: data, append: append };
    return pooled<void>(() => runWriteText(move(request)));
}

type CopyRequest = { from: string, to: string, policy: CopyPolicy };

function runCopyWithPolicy(input: owned<CopyRequest>): void {
    const { from, to, policy } = move(input);
    copyWithPolicy(from, to, move(policy));
}

export function cpNative(from: string, to: string, policy: owned<CopyPolicy>): Task<void> {
    const request: CopyRequest = { from: from, to: to, policy: move(policy) };
    return pooled<void>(() => runCopyWithPolicy(move(request)));
}

type Paths = { source: string, target: string };

function runCopyContents(input: owned<Paths>): void {
    copyContents(input.source, input.target);
}

export function copyContentsTask(source: string, target: string): Task<void> {
    const request: Paths = { source: source, target: target };
    return pooled<void>(() => runCopyContents(move(request)));
}

type Folder = { path: string, parents: boolean };

function runMakeFolder(input: owned<Folder>): string | null {
    return makeFolder(input.path, input.parents);
}

export function makeFolderTask(path: string, parents: boolean): Task<string | null> {
    const request: Folder = { path: path, parents: parents };
    return pooled<string | null>(() => runMakeFolder(move(request)));
}

function runMakeTemporary(input: owned<string>): string {
    return makeTemporary(input);
}

export function makeTemporaryTask(prefix: string): Task<string> {
    return pooled<string>(() => runMakeTemporary(prefix));
}

function runListFolder(input: owned<string>): string[] {
    return listFolder(input);
}

export function listFolderTask(path: string): Task<string[]> {
    return pooled<string[]>(() => runListFolder(path));
}

function runRenameEntry(input: owned<Paths>): void {
    renameEntry(input.source, input.target);
}

export function renameEntryTask(source: string, target: string): Task<void> {
    const request: Paths = { source: source, target: target };
    return pooled<void>(() => runRenameEntry(move(request)));
}

type Link = { target: string, path: string };

function runMakeLink(input: owned<Link>): void {
    makeLink(input.target, input.path);
}

export function makeLinkTask(target: string, path: string): Task<void> {
    const request: Link = { target: target, path: path };
    return pooled<void>(() => runMakeLink(move(request)));
}

function runRemoveFile(input: owned<string>): void {
    removeFile(input);
}

export function removeFileTask(path: string): Task<void> {
    return pooled<void>(() => runRemoveFile(path));
}

type Removal = { path: string, force: boolean, recursive: boolean };

function runRemoveEntry(input: owned<Removal>): void {
    removeEntry(input.path, input.force, input.recursive);
}

export function removeEntryTask(path: string, force: boolean, recursive: boolean): Task<void> {
    const request: Removal = { path: path, force: force, recursive: recursive };
    return pooled<void>(() => runRemoveEntry(move(request)));
}

type Access = { path: string, mode: uint32 };

function runAccessPath(input: owned<Access>): void {
    accessPath(input.path, input.mode);
}

export function accessPathTask(path: string, mode: uint32): Task<void> {
    const request: Access = { path: path, mode: mode };
    return pooled<void>(() => runAccessPath(move(request)));
}

type Mode = { path: string, mode: uint32 };

function runChangeMode(input: owned<Mode>): void {
    changeMode(input.path, input.mode);
}

export function changeModeTask(path: string, mode: uint32): Task<void> {
    const request: Mode = { path: path, mode: mode };
    return pooled<void>(() => runChangeMode(move(request)));
}

type Owner = { path: string, uid: int32, gid: int32, follow: boolean };

function runChangeOwner(input: owned<Owner>): void {
    changeOwner(input.path, input.uid, input.gid, input.follow);
}

export function changeOwnerTask(path: string, uid: int32, gid: int32, follow: boolean): Task<void> {
    const request: Owner = { path: path, uid: uid, gid: gid, follow: follow };
    return pooled<void>(() => runChangeOwner(move(request)));
}

type Times = { path: string, times: int64[4], follow: boolean };

function runChangeTimes(input: owned<Times>): void {
    changeTimes(input.path, input.times, input.follow);
}

export function changeTimesTask(path: string, times: owned<int64[4]>, follow: boolean): Task<void> {
    const request: Times = { path: path, times: move(times), follow: follow };
    return pooled<void>(() => runChangeTimes(move(request)));
}

type HardLink = { path: string, destination: string };

function runMakeHardLink(input: owned<HardLink>): void {
    makeHardLink(input.path, input.destination);
}

export function makeHardLinkTask(path: string, destination: string): Task<void> {
    const request: HardLink = { path: path, destination: destination };
    return pooled<void>(() => runMakeHardLink(move(request)));
}

function runReadLink(input: owned<string>): string {
    return readLink(input);
}

export function readLinkTask(path: string): Task<string> {
    return pooled<string>(() => runReadLink(path));
}

function runRemoveFolder(input: owned<string>): void {
    removeFolder(input);
}

export function removeFolderTask(path: string): Task<void> {
    return pooled<void>(() => runRemoveFolder(path));
}

type Truncate = { path: string, length: int64 };

function runTruncateFile(input: owned<Truncate>): void {
    truncateFile(input.path, input.length);
}

export function truncateFileTask(path: string, length: int64): Task<void> {
    const request: Truncate = { path: path, length: length };
    return pooled<void>(() => runTruncateFile(move(request)));
}

function runFileSystemNumbers(input: owned<string>): int64[7] {
    return fileSystemNumbers(input);
}

export function fileSystemNumbersTask(path: string): Task<int64[7]> {
    return pooled<int64[7]>(() => runFileSystemNumbers(path));
}

function runDirectoryPage(input: owned<string>): DirectoryPage {
    return directoryPage(input);
}

export function directoryTask(path: string): Task<DirectoryPage> {
    return pooled<DirectoryPage>(() => runDirectoryPage(path));
}
