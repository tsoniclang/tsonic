# File and terminal I/O

## node:fs

    export class MakeDirectoryOptions { constructor(); recursive: boolean | null }
    export class RmOptions { constructor(); force: boolean | null; recursive: boolean | null }
    export class Stats { constructor(size: int64, mtimeMs: float64, file: boolean, folder: boolean, link: boolean); readonly size: int64; readonly mtimeMs: float64; isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean }
    export function appendFileSync(path: string, data: string): void;
    export function copyFileSync(from: string, to: string): void;
    export function existsSync(path: string): boolean;
    export function lstatSync(path: string): Stats;
    export function mkdirSync(path: string): void;
    export function mkdtempSync(prefix: string): string;
    export function readFileSync(path: string): uint8[];
    export function readFileSync(path: string, encoding: string): string;
    export function readdirSync(path: string): string[];          // in no fixed order
    export function realpathSync(path: string): string;
    export function renameSync(from: string, to: string): void;
    export function rmSync(path: string): void;
    export function rmSync(path: string, options: RmOptions): void;
    export function statSync(path: string): Stats;
    export function symlinkSync(target: string, path: string): void;
    export function unlinkSync(path: string): void;
    export function writeFileSync(path: string, data: string): void;
    export function writeFileSync(path: string, data: Slice<uint8>): void;
    export class Dirent { constructor(name: string, parentPath: string, file: boolean, folder: boolean, link: boolean, fifo: boolean, socket: boolean, blockDevice: boolean, characterDevice: boolean); readonly name: string; readonly parentPath: string; isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean; isFIFO(): boolean; isSocket(): boolean; isBlockDevice(): boolean; isCharacterDevice(): boolean }
    export class ReadDirectoryOptions { constructor(); recursive: boolean | null }
    export class ReadDirectoryEntriesOptions { constructor(); recursive: boolean | null }
    export class OpenOptions { constructor(flags: string); flags: string; mode: uint32 | null }
    export class CopyOptions { constructor(); recursive: boolean | null; dereference: boolean | null; force: boolean | null; errorOnExist: boolean | null; preserveTimestamps: boolean | null; verbatimSymlinks: boolean | null }
    export class GlobOptions { constructor(); cwd: string | null; exclude: string[] | null }
    export class StatFs { constructor(type: int64, bsize: int64, blocks: int64, bfree: int64, bavail: int64, files: int64, ffree: int64); readonly type: int64; readonly bsize: int64; readonly blocks: int64; readonly bfree: int64; readonly bavail: int64; readonly files: int64; readonly ffree: int64 }
    export class StatOptions { constructor(); throwIfNoEntry: boolean | null }
    export class constants { static readonly F_OK: uint32 = 0; static readonly R_OK: uint32 = 4; static readonly W_OK: uint32 = 2; static readonly X_OK: uint32 = 1 }
    export class WatchEvent { constructor(eventType: string, filename: string | null); readonly eventType: string; readonly filename: string | null }
    export class WatchOptions { constructor(); persistent: boolean | null; recursive: boolean | null }
    export class StreamOptions { constructor(); flags: string | null; encoding: string | null; start: int64 | null; end: int64 | null; highWaterMark: uint32 | null; autoClose: boolean | null }
    export class WriteStreamOptions { constructor(); flags: string | null; encoding: string | null; mode: uint32 | null; highWaterMark: uint32 | null; autoClose: boolean | null; start: int64 | null }
    export class FileHandle { constructor(handle: owned<FileHandleHandle>); readSync(buffer: mut<Slice<uint8>>, position: int64 | null): uint32; writeSync(data: Slice<uint8>, position: int64 | null): uint32; writeSync(data: string, position: int64 | null): uint32; closeSync(): void; release(this: mut<FileHandle>): void; read(position: int64 | null, length: uint32): Task<uint8[]>; write(data: owned<uint8[]>, position: int64 | null): Task<uint32>; write(data: string, position: int64 | null): Task<uint32>; stat(): Task<Stats>; truncate(length: int64): Task<void>; sync(): Task<void>; close(): Task<void>; isClosed(): boolean }
    export class FSWatcher { constructor(handle: owned<FSWatcherHandle>, listener: owned<(event: WatchEvent) => void>); onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onChange(listener: owned<(event: WatchEvent) => void>): origins<EventSubscription, listener>; close(): void; isClosed(): boolean }
    export function readdirSync(path: string, options: ReadDirectoryOptions): string[];
    export function mkdirSync(path: string, options: MakeDirectoryOptions): string | null;
    export function symlinkSync(target: string, path: string, type: string): void;
    export function readSync(file: FileHandle, buffer: mut<Slice<uint8>>, position: int64 | null): uint32;
    export function writeSync(file: FileHandle, data: Slice<uint8>, position: int64 | null): uint32;
    export function writeSync(file: FileHandle, data: string, position: int64 | null): uint32;
    export function closeSync(file: FileHandle): void;
    export function statSync(path: string, options: StatOptions): Stats | null;
    export function cpSync(from: string, to: string): void;
    export function cpSync(from: string, to: string, options: CopyOptions): void;
    export function rmdirSync(path: string): void;
    export function linkSync(existing: string, path: string): void;
    export function chownSync(path: string, uid: int32, gid: int32): void;
    export function lchownSync(path: string, uid: int32, gid: int32): void;
    export function lutimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void;
    export function statfsSync(path: string): StatFs;
    export function opendirSync(path: string): Sequence<Dirent>;
    export function globSync(pattern: string): string[];
    export function globSync(pattern: string, options: GlobOptions): string[];
    export function accessSync(path: string): void;
    export function accessSync(path: string, mode: uint32): void;
    export function appendFileSync(path: string, data: Slice<uint8>): void;
    export function chmodSync(path: string, mode: uint32): void;
    export function createReadStream(path: string): Readable;
    export function createReadStream(path: string, options: StreamOptions): Readable;
    export function createWriteStream(path: string): Writable;
    export function createWriteStream(path: string, options: WriteStreamOptions): Writable;
    export function lstatSync(path: string, options: StatOptions): Stats | null;
    export function openSync(path: string): FileHandle;
    export function openSync(path: string, options: OpenOptions): FileHandle;
    export function readdirEntriesSync(path: string): Dirent[];
    export function readdirEntriesSync(path: string, options: ReadDirectoryEntriesOptions): Dirent[];
    export function readlinkSync(path: string): string;
    export function truncateSync(path: string, length: int64): void;
    export function utimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void;
    export function watch(path: string, listener: owned<(event: WatchEvent) => void>): origins<FSWatcher, listener>;
    export function watch(path: string, options: WatchOptions, listener: owned<(event: WatchEvent) => void>): origins<FSWatcher, listener>;

## node:crypto

    export class Hash { constructor(handle: owned<HashHandle>); update(this: mut<Hash>, data: string): Hash; update(this: mut<Hash>, data: Slice<uint8>): Hash; update(this: mut<Hash>, data: string, encoding: string): Hash; digest(this: mut<Hash>): uint8[]; digest(this: mut<Hash>, encoding: string): string; copy(): Hash }
    export class Hmac { constructor(handle: owned<HmacHandle>); update(this: mut<Hmac>, data: string): Hmac; update(this: mut<Hmac>, data: Slice<uint8>): Hmac; update(this: mut<Hmac>, data: string, encoding: string): Hmac; digest(this: mut<Hmac>): uint8[]; digest(this: mut<Hmac>, encoding: string): string }
    export class Cipher { constructor(handle: owned<CipherHandle>); update(this: mut<Cipher>, data: string): uint8[]; update(this: mut<Cipher>, data: Slice<uint8>): uint8[]; update(this: mut<Cipher>, data: string, inputEncoding: string): uint8[]; final(this: mut<Cipher>): uint8[]; final(this: mut<Cipher>, outputEncoding: string): string; setAAD(this: mut<Cipher>, data: Slice<uint8>): void; getAuthTag(this: mut<Cipher>): uint8[]; setAutoPadding(this: mut<Cipher>, enabled: boolean): Cipher }
    export class Decipher { constructor(handle: owned<DecipherHandle>); update(this: mut<Decipher>, data: string): uint8[]; update(this: mut<Decipher>, data: Slice<uint8>): uint8[]; update(this: mut<Decipher>, data: string, inputEncoding: string): uint8[]; final(this: mut<Decipher>): uint8[]; final(this: mut<Decipher>, outputEncoding: string): string; setAAD(this: mut<Decipher>, data: Slice<uint8>): void; setAuthTag(this: mut<Decipher>, tag: Slice<uint8>): void; setAutoPadding(this: mut<Decipher>, enabled: boolean): Decipher }
    export class Sign { constructor(handle: owned<SignHandle>); update(this: mut<Sign>, data: string): Sign; update(this: mut<Sign>, data: Slice<uint8>): Sign; update(this: mut<Sign>, data: string, encoding: string): Sign; sign(this: mut<Sign>, privateKey: string | uint8[]): uint8[]; sign(this: mut<Sign>, privateKey: string | uint8[], encoding: string): string }
    export class Verify { constructor(handle: owned<VerifyHandle>); update(this: mut<Verify>, data: string): Verify; update(this: mut<Verify>, data: Slice<uint8>): Verify; update(this: mut<Verify>, data: string, encoding: string): Verify; verify(this: mut<Verify>, publicKey: string | uint8[], signature: Slice<uint8>): boolean; verify(this: mut<Verify>, publicKey: string | uint8[], signature: string, encoding: string): boolean }
    export class ScryptOptions { constructor(); N: uint32 | null; r: uint32 | null; p: uint32 | null; maxmem: uint32 | null }
    export class KeyPairOptions { constructor(); constructor(modulusLength: uint32); namedCurve: string | null; modulusLength: uint32 | null }
    export class KeyPair { constructor(publicKey: string, privateKey: string); readonly publicKey: string; readonly privateKey: string }
    export function hash(algorithm: string, data: string): string;
    export function hash(algorithm: string, data: Slice<uint8>): string;
    export function createHash(algorithm: string): Hash;
    export function createHmac(algorithm: string, key: Slice<uint8>): Hmac;
    export function createCipheriv(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): Cipher;
    export function createDecipheriv(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): Decipher;
    export function timingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean;
    export function randomBytes(count: uint32): uint8[];
    export function randomUUID(): string;
    export function randomInt(max: uint32): uint32;
    export function randomInt(min: uint32, max: uint32): uint32;
    export function pbkdf2Sync(password: Slice<uint8>, salt: Slice<uint8>, iterations: uint32, keylen: uint32, digest: string): uint8[];
    export function pbkdf2(password: owned<uint8[]>, salt: owned<uint8[]>, iterations: uint32, keylen: uint32, digest: string): Task<uint8[]>;
    export function scryptSync(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32): uint8[];
    export function scryptSync(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32, options: ScryptOptions): uint8[];
    export function scrypt(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32): Task<uint8[]>;
    export function scrypt(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, options: ScryptOptions): Task<uint8[]>;
    export function createSign(algorithm: string): Sign;
    export function createVerify(algorithm: string): Verify;
    export function generateKeyPair(type: string, options: KeyPairOptions): Task<KeyPair>;
    export function generateKeyPairSync(type: string, options: KeyPairOptions): KeyPair;
    export class KeyObject { constructor(handle: owned<KeyObjectHandle>); readonly type: string; readonly asymmetricKeyType: string | null; readonly symmetricKeySize: uint32 | null; supply(target: mut<KeyInput>): void }
    export function createPrivateKey(pem: string): KeyObject;
    export function createPublicKey(pem: string): KeyObject;
    export function createPublicKey(key: KeyObject): KeyObject;
    export function createSecretKey(bytes: Slice<uint8>): KeyObject;
    export function diffieHellman(privateKey: KeyObject, publicKey: KeyObject): uint8[];
    export function hkdfSync(digest: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[];
    export function hkdf(digest: string, key: owned<uint8[]>, salt: owned<uint8[]>, info: owned<uint8[]>, length: uint32): Task<uint8[]>;
    export function sign(algorithm: string | null, data: Slice<uint8>, key: KeyObject): uint8[];
    export function verify(algorithm: string | null, data: Slice<uint8>, key: KeyObject, signature: Slice<uint8>): boolean;
    export function randomFillSync(buffer: mut<Slice<uint8>>): void;
    export function randomFill(buffer: owned<uint8[]>): Task<uint8[]>;
    export function getHashes(): string[];
    export function getCiphers(): string[];

## node:fs/promises

    export function copyFile(from: string, to: string): Task<void>;
    export function mkdir(path: string): Task<void>;
    export function mkdtemp(prefix: string): Task<string>;
    export function readFile(path: string): Task<uint8[]>;
    export function readFile(path: string, encoding: string): Task<string>;
    export function readdir(path: string): Task<string[]>;         // in no fixed order
    export function rename(from: string, to: string): Task<void>;
    export function rm(path: string): Task<void>;
    export function rm(path: string, options: RmOptions): Task<void>;
    export function stat(path: string): Task<Stats>;
    export function unlink(path: string): Task<void>;
    export function writeFile(path: string, data: string): Task<void>;
    export function writeFile(path: string, data: owned<uint8[]>): Task<void>;
These are the functions of `node:fs` with `Sync`, with the result as a `Task`. The classes `MakeDirectoryOptions`, `RmOptions` and `Stats` are those of `node:fs`.
    export function cp(from: string, to: string): Task<void>;
    export function cp(from: string, to: string, options: CopyOptions): Task<void>;
    export function rmdir(path: string): Task<void>;
    export function link(existing: string, path: string): Task<void>;
    export function chown(path: string, uid: int32, gid: int32): Task<void>;
    export function lchown(path: string, uid: int32, gid: int32): Task<void>;
    export function lutimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): Task<void>;
    export function statfs(path: string): Task<StatFs>;
    export function opendir(path: string): AsyncSequence<Dirent>;
    export function glob(pattern: string): AsyncSequence<string>;
    export function glob(pattern: string, options: owned<GlobOptions>): AsyncSequence<string>;
    export function readdir(path: string, options: ReadDirectoryOptions): Task<string[]>;
    export function mkdir(path: string, options: MakeDirectoryOptions): Task<string | null>;
    export function symlink(target: string, path: string): Task<void>;
    export function symlink(target: string, path: string, type: string): Task<void>;
    export function access(path: string): Task<void>;
    export function access(path: string, mode: uint32): Task<void>;
    export function appendFile(path: string, data: string): Task<void>;
    export function appendFile(path: string, data: owned<uint8[]>): Task<void>;
    export function chmod(path: string, mode: uint32): Task<void>;
    export function lstat(path: string): Task<Stats>;
    export function lstat(path: string, options: StatOptions): Task<Stats | null>;
    export function open(path: string): Task<FileHandle>;
    export function open(path: string, options: OpenOptions): Task<FileHandle>;
    export function readdirEntries(path: string): Task<Dirent[]>;
    export function readdirEntries(path: string, options: ReadDirectoryEntriesOptions): Task<Dirent[]>;
    export function readlink(path: string): Task<string>;
    export function truncate(path: string, length: int64): Task<void>;
    export function utimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): Task<void>;
    export function watch(path: string): AsyncSequence<WatchEvent>;
    export function watch(path: string, options: WatchOptions): AsyncSequence<WatchEvent>;

## node:readline

    export class ReadLineOptions { constructor(input: owned<ReadableSource>); input: ReadableSource; output: WritableSink | null; prompt: string | null; terminal: boolean | null; historySize: uint32 | null; removeHistoryDuplicates: boolean | null; crlfDelay: uint32 | null; tabSize: uint32 | null }
    export class Interface { constructor(handle: owned<InterfaceHandle>); lines(): AsyncSequence<string>; question(query: string, callback: owned<(answer: string) => void>): void; prompt(preserveCursor: boolean): void; prompt(): void; setPrompt(prompt: string): void; getPrompt(): string; write(data: string): void; pause(): void; resume(): void; close(): void; isClosed(): boolean }
    export function createInterface(input: owned<ReadableSource>, output: owned<WritableSink>): Interface;
    export function createInterface(options: owned<ReadLineOptions>): Interface;

## node:readline/promises

    export class Interface { constructor(handle: owned<InterfaceHandle>); lines(): AsyncSequence<string>; question(query: string): Task<string>; prompt(preserveCursor: boolean): void; prompt(): void; setPrompt(prompt: string): void; getPrompt(): string; write(data: string): void; pause(): void; resume(): void; close(): void; isClosed(): boolean }
    export function createInterface(input: owned<ReadableSource>, output: owned<WritableSink>): Interface;
    export function createInterface(options: owned<ReadLineOptions>): Interface;

## node:tty

    export function isatty(fd: int32): boolean;
    export class WindowSize implements ImplicitlyCopyable { readonly columns: uint32; readonly rows: uint32; constructor(columns: uint32, rows: uint32) }
    export class WriteStream implements WritableSink, StreamCompletion { constructor(error: boolean); write(text: string): void; write(data: owned<uint8[]>): Task<void>; end(): Task<void>; close(): void; isClosed(): boolean; destroyed(): boolean; writableEnded(): boolean; isTTY(): boolean; columns(): uint32 | null; rows(): uint32 | null; getWindowSize(): WindowSize; getColorDepth(): uint32; hasColors(count: uint32): boolean; hasColors(): boolean; clearLine(direction: int32): boolean; clearScreenDown(): boolean; cursorTo(x: int32, y: int32): boolean; cursorTo(x: int32): boolean; moveCursor(dx: int32, dy: int32): boolean; writable(): Writable; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onDrain(listener: owned<() => void>): origins<EventSubscription, listener>; onResize(listener: owned<() => void>): origins<EventSubscription, listener>; finished(): Task<void> }
    export class ReadStream implements ReadableSource, StreamCompletion { constructor(handle: owned<ReadStreamHandle>); read(): Task<uint8[] | null>; readText(): Task<string | null>; close(): void; isClosed(): boolean; destroyed(): boolean; isTTY(): boolean; isRaw(): boolean; setRawMode(enabled: boolean): void; readable(): Readable; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; values(): AsyncSequence<uint8[]>; finished(): Task<void> }
