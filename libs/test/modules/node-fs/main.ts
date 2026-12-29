import {
    CopyOptions,
    Dirent,
    FSWatcher,
    FileHandle,
    GlobOptions,
    MakeDirectoryOptions,
    OpenOptions,
    ReadDirectoryEntriesOptions,
    ReadDirectoryOptions,
    RmOptions,
    StatFs,
    StatOptions,
    Stats,
    StreamOptions,
    WatchEvent,
    WatchOptions,
    WriteStreamOptions,
    accessSync,
    appendFileSync,
    chmodSync,
    chownSync,
    constants,
    copyFileSync,
    cpSync,
    createReadStream,
    createWriteStream,
    existsSync,
    globSync,
    lchownSync,
    linkSync,
    lstatSync,
    lutimesSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    opendirSync,
    readFileSync,
    readdirEntriesSync,
    readdirSync,
    readlinkSync,
    realpathSync,
    renameSync,
    rmSync,
    rmdirSync,
    statSync,
    statfsSync,
    symlinkSync,
    truncateSync,
    unlinkSync,
    utimesSync,
    watch,
    writeFileSync,
} from "node:fs";

export function main(): void {
    if (!existsSync("package.json")) {
        throw new Error("exists");
    }
    const bytes = readFileSync("package.json");
    if (bytes.len() === 0 || !statSync("package.json").isFile()) {
        throw new Error("read");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkCopyOptionsFields(subject: CopyOptions): void {
    observe(subject.recursive);
    observe(subject.dereference);
    observe(subject.force);
    observe(subject.errorOnExist);
    observe(subject.preserveTimestamps);
    observe(subject.verbatimSymlinks);
}

function checkCopyOptionsConstruction(): void {
    new CopyOptions();
}

function checkDirentFields(subject: Dirent): void {
    observe(subject.name);
    observe(subject.parentPath);
}

function checkDirentConstruction(
    name: string,
    parentPath: string,
    file: boolean,
    folder: boolean,
    link: boolean,
    fifo: boolean,
    socket: boolean,
    blockDevice: boolean,
    characterDevice: boolean,
): void {
    new Dirent(name, parentPath, file, folder, link, fifo, socket, blockDevice, characterDevice);
}

function checkDirentIsFile(subject: Dirent): void {
    subject.isFile();
}
function checkDirentIsDirectory(subject: Dirent): void {
    subject.isDirectory();
}
function checkDirentIsSymbolicLink(subject: Dirent): void {
    subject.isSymbolicLink();
}
function checkDirentIsFIFO(subject: Dirent): void {
    subject.isFIFO();
}
function checkDirentIsSocket(subject: Dirent): void {
    subject.isSocket();
}
function checkDirentIsBlockDevice(subject: Dirent): void {
    subject.isBlockDevice();
}
function checkDirentIsCharacterDevice(subject: Dirent): void {
    subject.isCharacterDevice();
}

function checkFSWatcherOnError(subject: FSWatcher, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkFSWatcherOnChange(subject: FSWatcher, listener: owned<(event: WatchEvent) => void>): void {
    subject.onChange(move(listener));
}

function checkFSWatcherClose(subject: FSWatcher): void {
    subject.close();
}
function checkFSWatcherIsClosed(subject: FSWatcher): void {
    subject.isClosed();
}

function checkFileHandleRead(subject: FileHandle, position: int64 | null, length: uint32): void {
    subject.read(position, length);
}

function checkFileHandleWrite(subject: FileHandle, data: string, position: int64 | null): void {
    subject.write(data, position);
}

function checkFileHandleStat(subject: FileHandle): void {
    subject.stat();
}
function checkFileHandleTruncate(subject: FileHandle, length: int64): void {
    subject.truncate(length);
}
function checkFileHandleSync(subject: FileHandle): void {
    subject.sync();
}
function checkFileHandleClose(subject: FileHandle): void {
    subject.close();
}

function checkFileHandleReadSync(subject: FileHandle, buffer: mut<Slice<uint8>>, position: int64 | null): void {
    subject.readSync(buffer, position);
}

function checkFileHandleWriteSync(subject: FileHandle, data: string, position: int64 | null): void {
    subject.writeSync(data, position);
}

function checkFileHandleCloseSync(subject: FileHandle): void {
    subject.closeSync();
}
function checkFileHandleIsClosed(subject: FileHandle): void {
    subject.isClosed();
}

function checkGlobOptionsFields(subject: GlobOptions): void {
    observe(subject.cwd);
    observe(subject.exclude);
}

function checkGlobOptionsConstruction(): void {
    new GlobOptions();
}
function checkMakeDirectoryOptionsFields(subject: MakeDirectoryOptions): void {
    observe(subject.recursive);
}
function checkMakeDirectoryOptionsConstruction(): void {
    new MakeDirectoryOptions();
}

function checkOpenOptionsFields(subject: OpenOptions): void {
    observe(subject.flags);
    observe(subject.mode);
}

function checkOpenOptionsConstruction(flags: string): void {
    new OpenOptions(flags);
}

function checkReadDirectoryEntriesOptionsFields(subject: ReadDirectoryEntriesOptions): void {
    observe(subject.recursive);
}

function checkReadDirectoryEntriesOptionsConstruction(): void {
    new ReadDirectoryEntriesOptions();
}
function checkReadDirectoryOptionsFields(subject: ReadDirectoryOptions): void {
    observe(subject.recursive);
}
function checkReadDirectoryOptionsConstruction(): void {
    new ReadDirectoryOptions();
}

function checkRmOptionsFields(subject: RmOptions): void {
    observe(subject.force);
    observe(subject.recursive);
}

function checkRmOptionsConstruction(): void {
    new RmOptions();
}

function checkStatFsFields(subject: StatFs): void {
    observe(subject.type);
    observe(subject.bsize);
    observe(subject.blocks);
    observe(subject.bfree);
    observe(subject.bavail);
    observe(subject.files);
    observe(subject.ffree);
}

function checkStatFsConstruction(
    type: int64,
    bsize: int64,
    blocks: int64,
    bfree: int64,
    bavail: int64,
    files: int64,
    ffree: int64,
): void {
    new StatFs(type, bsize, blocks, bfree, bavail, files, ffree);
}

function checkStatOptionsFields(subject: StatOptions): void {
    observe(subject.throwIfNoEntry);
}
function checkStatOptionsConstruction(): void {
    new StatOptions();
}

function checkStatsFields(subject: Stats): void {
    observe(subject.size);
    observe(subject.mtimeMs);
}

function checkStatsConstruction(size: int64, mtimeMs: float64, file: boolean, folder: boolean, link: boolean): void {
    new Stats(size, mtimeMs, file, folder, link);
}

function checkStatsIsFile(subject: Stats): void {
    subject.isFile();
}
function checkStatsIsDirectory(subject: Stats): void {
    subject.isDirectory();
}
function checkStatsIsSymbolicLink(subject: Stats): void {
    subject.isSymbolicLink();
}

function checkStreamOptionsFields(subject: StreamOptions): void {
    observe(subject.flags);
    observe(subject.encoding);
    observe(subject.start);
    observe(subject.end);
    observe(subject.highWaterMark);
    observe(subject.autoClose);
}

function checkStreamOptionsConstruction(): void {
    new StreamOptions();
}

function checkWatchEventFields(subject: WatchEvent): void {
    observe(subject.eventType);
    observe(subject.filename);
}

function checkWatchEventConstruction(eventType: string, filename: string | null): void {
    new WatchEvent(eventType, filename);
}

function checkWatchOptionsFields(subject: WatchOptions): void {
    observe(subject.persistent);
    observe(subject.recursive);
}

function checkWatchOptionsConstruction(): void {
    new WatchOptions();
}

function checkWriteStreamOptionsFields(subject: WriteStreamOptions): void {
    observe(subject.flags);
    observe(subject.encoding);
    observe(subject.mode);
    observe(subject.highWaterMark);
    observe(subject.autoClose);
    observe(subject.start);
}

function checkWriteStreamOptionsConstruction(): void {
    new WriteStreamOptions();
}
function checkAccessSync(path: string): void {
    accessSync(path);
}
function checkAppendFileSync(path: string, data: string): void {
    appendFileSync(path, data);
}
function checkChmodSync(path: string, mode: uint32): void {
    chmodSync(path, mode);
}
function checkChownSync(path: string, uid: int32, gid: int32): void {
    chownSync(path, uid, gid);
}

function checkConstantsConstants(): void {
    observe(constants.F_OK);
    observe(constants.R_OK);
    observe(constants.W_OK);
    observe(constants.X_OK);
}

function checkCopyFileSync(from: string, to: string): void {
    copyFileSync(from, to);
}
function checkCpSync(from: string, to: string): void {
    cpSync(from, to);
}
function checkCreateReadStream(path: string): void {
    createReadStream(path);
}
function checkCreateWriteStream(path: string): void {
    createWriteStream(path);
}
function checkExistsSync(path: string): void {
    existsSync(path);
}
function checkGlobSync(pattern: string): void {
    globSync(pattern);
}
function checkLchownSync(path: string, uid: int32, gid: int32): void {
    lchownSync(path, uid, gid);
}
function checkLinkSync(existing: string, path: string): void {
    linkSync(existing, path);
}
function checkLstatSync(path: string): void {
    lstatSync(path);
}

function checkLutimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    lutimesSync(path, atimeSeconds, mtimeSeconds);
}

function checkMkdirSync(path: string): void {
    mkdirSync(path);
}
function checkMkdtempSync(prefix: string): void {
    mkdtempSync(prefix);
}
function checkOpenSync(path: string): void {
    openSync(path);
}
function checkOpendirSync(path: string): void {
    opendirSync(path);
}
function checkReadFileSync(path: string): void {
    readFileSync(path);
}
function checkReaddirEntriesSync(path: string): void {
    readdirEntriesSync(path);
}
function checkReaddirSync(path: string): void {
    readdirSync(path);
}
function checkReadlinkSync(path: string): void {
    readlinkSync(path);
}
function checkRealpathSync(path: string): void {
    realpathSync(path);
}
function checkRenameSync(from: string, to: string): void {
    renameSync(from, to);
}
function checkRmSync(path: string): void {
    rmSync(path);
}
function checkRmdirSync(path: string): void {
    rmdirSync(path);
}
function checkStatSync(path: string): void {
    statSync(path);
}
function checkStatfsSync(path: string): void {
    statfsSync(path);
}
function checkSymlinkSync(target: string, path: string): void {
    symlinkSync(target, path);
}
function checkTruncateSync(path: string, length: int64): void {
    truncateSync(path, length);
}
function checkUnlinkSync(path: string): void {
    unlinkSync(path);
}

function checkUtimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    utimesSync(path, atimeSeconds, mtimeSeconds);
}

function checkWatch(path: string, listener: owned<(event: WatchEvent) => void>): void {
    watch(path, move(listener));
}

function checkWriteFileSync(path: string, data: string): void {
    writeFileSync(path, data);
}
