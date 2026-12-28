import { blocking } from "common:tasks/blocking";
import type { CopyPolicy, DirectoryPage } from "common:fs/types";
import {
    accessPath, changeMode, changeOwner, changeTimes, copyContents, directoryPage, fileSystemNumbers,
    listFolder, makeFolder, makeHardLink, makeLink, makeTemporary, readBytes, readLink, removeEntry,
    removeFile, removeFolder, statNumbers, statOptional, truncateFile, writeBytes, writeText
} from "platform:fs";
import { cpNative as copyWithPolicy, readText, renameEntry } from "./operations";

type StatPath = { path: string, follow: boolean };

function runStatNumbers(input: owned<StatPath>): int64[8] {
    return statNumbers(input.path, input.follow);
}

export function statNumbersTask(path: string, follow: boolean): Task<int64[8]> {
    const request: StatPath = { path: path, follow: follow };
    return blocking(move(request), runStatNumbers);
}

type OptionalPath = { path: string, follow: boolean, required: boolean };

function runStatOptional(input: owned<OptionalPath>): int64[8] | null {
    return statOptional(input.path, input.follow, input.required);
}

export function statOptionalTask(path: string, follow: boolean, required: boolean): Task<int64[8] | null> {
    const request: OptionalPath = { path: path, follow: follow, required: required };
    return blocking(move(request), runStatOptional);
}

function runReadBytes(input: owned<string>): uint8[] {
    return readBytes(input);
}

export function readBytesTask(path: string): Task<uint8[]> {
    return blocking(path, runReadBytes);
}

type ReadText = { path: string, encoding: string };

function runReadText(input: owned<ReadText>): string {
    return readText(input.path, input.encoding);
}

export function readTextTask(path: string, encoding: string): Task<string> {
    const request: ReadText = { path: path, encoding: encoding };
    return blocking(move(request), runReadText);
}

type WriteBytes = { path: string, data: uint8[], append: boolean };

function runWriteBytes(input: owned<WriteBytes>): void {
    writeBytes(input.path, input.data, input.append);
}

export function writeBytesTask(path: string, data: owned<uint8[]>, append: boolean): Task<void> {
    const request: WriteBytes = { path: path, data: move(data), append: append };
    return blocking(move(request), runWriteBytes);
}

type WriteText = { path: string, data: string, append: boolean };

function runWriteText(input: owned<WriteText>): void {
    writeText(input.path, input.data, input.append);
}

export function writeTextTask(path: string, data: string, append: boolean): Task<void> {
    const request: WriteText = { path: path, data: data, append: append };
    return blocking(move(request), runWriteText);
}

type CopyRequest = { from: string, to: string, policy: CopyPolicy };

function runCopyWithPolicy(input: owned<CopyRequest>): void {
    const { from, to, policy } = move(input);
    copyWithPolicy(from, to, move(policy));
}

export function cpNative(from: string, to: string, policy: owned<CopyPolicy>): Task<void> {
    const request: CopyRequest = { from: from, to: to, policy: move(policy) };
    return blocking(move(request), runCopyWithPolicy);
}

type Paths = { source: string, target: string };

function runCopyContents(input: owned<Paths>): void {
    copyContents(input.source, input.target);
}

export function copyContentsTask(source: string, target: string): Task<void> {
    const request: Paths = { source: source, target: target };
    return blocking(move(request), runCopyContents);
}

type Folder = { path: string, parents: boolean };

function runMakeFolder(input: owned<Folder>): string | null {
    return makeFolder(input.path, input.parents);
}

export function makeFolderTask(path: string, parents: boolean): Task<string | null> {
    const request: Folder = { path: path, parents: parents };
    return blocking(move(request), runMakeFolder);
}

function runMakeTemporary(input: owned<string>): string {
    return makeTemporary(input);
}

export function makeTemporaryTask(prefix: string): Task<string> {
    return blocking(prefix, runMakeTemporary);
}

function runListFolder(input: owned<string>): string[] {
    return listFolder(input);
}

export function listFolderTask(path: string): Task<string[]> {
    return blocking(path, runListFolder);
}

function runRenameEntry(input: owned<Paths>): void {
    renameEntry(input.source, input.target);
}

export function renameEntryTask(source: string, target: string): Task<void> {
    const request: Paths = { source: source, target: target };
    return blocking(move(request), runRenameEntry);
}

type Link = { target: string, path: string };

function runMakeLink(input: owned<Link>): void {
    makeLink(input.target, input.path);
}

export function makeLinkTask(target: string, path: string): Task<void> {
    const request: Link = { target: target, path: path };
    return blocking(move(request), runMakeLink);
}

function runRemoveFile(input: owned<string>): void {
    removeFile(input);
}

export function removeFileTask(path: string): Task<void> {
    return blocking(path, runRemoveFile);
}

type Removal = { path: string, force: boolean, recursive: boolean };

function runRemoveEntry(input: owned<Removal>): void {
    removeEntry(input.path, input.force, input.recursive);
}

export function removeEntryTask(path: string, force: boolean, recursive: boolean): Task<void> {
    const request: Removal = { path: path, force: force, recursive: recursive };
    return blocking(move(request), runRemoveEntry);
}

type Access = { path: string, mode: uint32 };

function runAccessPath(input: owned<Access>): void {
    accessPath(input.path, input.mode);
}

export function accessPathTask(path: string, mode: uint32): Task<void> {
    const request: Access = { path: path, mode: mode };
    return blocking(move(request), runAccessPath);
}

type Mode = { path: string, mode: uint32 };

function runChangeMode(input: owned<Mode>): void {
    changeMode(input.path, input.mode);
}

export function changeModeTask(path: string, mode: uint32): Task<void> {
    const request: Mode = { path: path, mode: mode };
    return blocking(move(request), runChangeMode);
}

type Owner = { path: string, uid: int32, gid: int32, follow: boolean };

function runChangeOwner(input: owned<Owner>): void {
    changeOwner(input.path, input.uid, input.gid, input.follow);
}

export function changeOwnerTask(path: string, uid: int32, gid: int32, follow: boolean): Task<void> {
    const request: Owner = { path: path, uid: uid, gid: gid, follow: follow };
    return blocking(move(request), runChangeOwner);
}

type Times = { path: string, atime: float64, mtime: float64, follow: boolean };

function runChangeTimes(input: owned<Times>): void {
    changeTimes(input.path, input.atime, input.mtime, input.follow);
}

export function changeTimesTask(path: string, atime: float64, mtime: float64, follow: boolean): Task<void> {
    const request: Times = { path: path, atime: atime, mtime: mtime, follow: follow };
    return blocking(move(request), runChangeTimes);
}

type HardLink = { path: string, destination: string };

function runMakeHardLink(input: owned<HardLink>): void {
    makeHardLink(input.path, input.destination);
}

export function makeHardLinkTask(path: string, destination: string): Task<void> {
    const request: HardLink = { path: path, destination: destination };
    return blocking(move(request), runMakeHardLink);
}

function runReadLink(input: owned<string>): string {
    return readLink(input);
}

export function readLinkTask(path: string): Task<string> {
    return blocking(path, runReadLink);
}

function runRemoveFolder(input: owned<string>): void {
    removeFolder(input);
}

export function removeFolderTask(path: string): Task<void> {
    return blocking(path, runRemoveFolder);
}

type Truncate = { path: string, length: int64 };

function runTruncateFile(input: owned<Truncate>): void {
    truncateFile(input.path, input.length);
}

export function truncateFileTask(path: string, length: int64): Task<void> {
    const request: Truncate = { path: path, length: length };
    return blocking(move(request), runTruncateFile);
}

function runFileSystemNumbers(input: owned<string>): int64[7] {
    return fileSystemNumbers(input);
}

export function fileSystemNumbersTask(path: string): Task<int64[7]> {
    return blocking(path, runFileSystemNumbers);
}

function runDirectoryPage(input: owned<string>): DirectoryPage {
    return directoryPage(input);
}

export function directoryTask(path: string): Task<DirectoryPage> {
    return blocking(path, runDirectoryPage);
}
