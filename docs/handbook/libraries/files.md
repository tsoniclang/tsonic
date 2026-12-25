---
title: "Files and paths"
description: "Build a file name, read text or bytes, and remove temporary files even if a read fails."
spec: ["lld/16-our-libraries.md", "lld/13-modules.md", "lld/09-concurrency.md", "lld/08-failure.md"]
---

## Take a name apart

The [Node library](../modules/packages.md) supplies operations on the file system, processes and the network. Install `@tsonic/node-js@0.1.0` for the `node:` imports on this page. The path functions work on strings. They need no actual file.

```ts {file="file.ts" call="label()" gives='"sales.csv"'}
import { basename, join } from "node:path";

export function label(): string {
    const file = join("reports", "today", "sales.csv");
    return basename(file);
}
```

`join` uses the separators of the current system. `dirname` gives the folder and `extname` gives the final extension including its dot. A second argument to `basename` removes an exact suffix.

```ts {file="change.ts" call="replaceExtension()" gives='"total.html"'}
import { basename, dirname, extname, join } from "node:path";

export function replaceExtension(): string {
    const file = join("reports", "total.txt");
    const name = basename(file, extname(file));
    const output = join(dirname(file), name + ".html");
    return basename(output);
}
```

## Write and read text

Functions ending in `Sync` run before the next statement. `writeFileSync` creates a file or replaces its contents. Pass `"utf8"` to `readFileSync` to decode the bytes into a string.

```ts {file="note.ts" call="readBack()" gives='"café"'}
import { mkdtempSync, readFileSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";

export function readBack(): string {
    const folder = mkdtempSync("notes-");
    try {
        const file = join(folder, "order.txt");
        writeFileSync(file, "café");
        return readFileSync(file, "utf8");
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}
```

`mkdtempSync` adds a unique suffix to the prefix and creates the folder. A relative name starts in the working directory. The [finally block](../errors/finally.md) removes the folder and everything in it, even on the way out of `return`. Limit recursive removal to a folder you created for this purpose.

## Append an entry and list the folder

`appendFileSync` keeps the previous contents and adds the supplied text at the end. Include your own line break for a log. `readdirSync` returns entry names. It makes no promise about the order. Pass each name to `join` with its folder before reading.

```ts {file="log.ts" prints="orders.txt\nTea\nRice\n"}
import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, RmOptions } from "node:fs";
import { join } from "node:path";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync("logs-");
    try {
        const file = join(folder, "orders.txt");
        appendFileSync(file, "Tea\n");
        appendFileSync(file, "Rice\n");
        for (const entry of readdirSync(folder)) {
            stdout().write(entry + "\n");
            stdout().write(readFileSync(join(folder, entry), "utf8"));
        }
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}
```

## Read the bytes

Leave out the encoding to get a list of `uint8`. The last character of `café` occupies two bytes in UTF-8, so the file has five bytes.

```ts {file="bytes.ts" call="byteCount()" gives="5"}
import { mkdtempSync, readFileSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";

export function byteCount(): uint32 {
    const folder = mkdtempSync("bytes-");
    try {
        const file = join(folder, "order.txt");
        writeFileSync(file, "café");
        const bytes = readFileSync(file);
        return bytes.count;
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}
```

## Wait for a file

The functions in `node:fs/promises` return [tasks](../concurrency/async.md). Wait for a write to finish before reading the new file. A failed operation throws at `await`. This program reads the first line of a report and handles a missing second report.

```ts {file="report.ts" prints="Tea\nNo report yet\n"}
import { rmSync, RmOptions } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { stdout } from "node:process";

async function preview(file: string): Task<string> {
    try {
        const contents = await readFile(file, "utf8");
        const lines = contents.split("\n");
        return lines[0];
    } catch (error) {
        if (error.message.startsWith("ENOENT:")) return "No report yet";
        throw move(error);
    }
}

export async function main(): Task<void> {
    const folder = await mkdtemp("reports-");
    try {
        const today = join(folder, "today.txt");
        await writeFile(today, "Tea\nRice\n");
        stdout().write(await preview(today) + "\n");
        const tomorrow = join(folder, "tomorrow.txt");
        stdout().write(await preview(tomorrow) + "\n");
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}
```

An earlier test of whether a file exists cannot guarantee a later read. A different process could remove it in between. Handle the failure of the read itself. The example passes other errors back to the caller.

## Files, paths and streams

Each name appears once per module. See also [processes and utilities](process.md) and [networking](http.md). Follow the [Node signatures](https://github.com/tsoniclang/node-js/blob/main/docs/scope.md) for overloads and members.

| Module | Names |
| --- | --- |
| `node:path` | `basename`, `delimiter`, `dirname`, `extname`, `format`, `isAbsolute`, `join`, `matchesGlob`, `normalize`, `parse` |
| `node:path` | `ParsedPath`, `relative`, `resolve`, `sep`, `toNamespacedPath` |
| `node:path/posix` | Same names as `node:path`, using POSIX paths. |
| `node:path/win32` | Same names as `node:path`, using Windows paths. |
| `node:fs` | `accessSync`, `appendFileSync`, `chmodSync`, `chownSync`, `closeSync`, `constants`, `copyFileSync`, `CopyOptions`, `cpSync`, `createReadStream` |
| `node:fs` | `createWriteStream`, `Dirent`, `existsSync`, `FileHandle`, `FSWatcher`, `GlobOptions`, `globSync`, `lchownSync`, `linkSync`, `lstatSync` |
| `node:fs` | `lutimesSync`, `MakeDirectoryOptions`, `mkdirSync`, `mkdtempSync`, `opendirSync`, `OpenOptions`, `openSync`, `ReadDirectoryEntriesOptions`, `ReadDirectoryOptions`, `readdirEntriesSync` |
| `node:fs` | `readdirSync`, `readFileSync`, `readlinkSync`, `readSync`, `realpathSync`, `renameSync`, `rmdirSync`, `RmOptions`, `rmSync`, `StatFs` |
| `node:fs` | `statfsSync`, `StatOptions`, `Stats`, `statSync`, `StreamOptions`, `symlinkSync`, `truncateSync`, `unlinkSync`, `utimesSync`, `watch` |
| `node:fs` | `WatchEvent`, `WatchOptions`, `writeFileSync`, `WriteStreamOptions`, `writeSync` |
| `node:fs/promises` | `access`, `appendFile`, `chmod`, `chown`, `copyFile`, `cp`, `glob`, `lchown`, `link`, `lstat` |
| `node:fs/promises` | `lutimes`, `mkdir`, `mkdtemp`, `open`, `opendir`, `readdir`, `readdirEntries`, `readFile`, `readlink`, `rename` |
| `node:fs/promises` | `rm`, `rmdir`, `stat`, `statfs`, `symlink`, `truncate`, `unlink`, `utimes`, `watch`, `writeFile` |
| `node:readline` | `createInterface`, `Interface`, `ReadLineOptions` |
| `node:readline/promises` | `createInterface`, `Interface` |
| `node:tty` | `isatty`, `ReadStream`, `WindowSize`, `WriteStream` |
| `node:buffer` | `Buffer`, `isAscii`, `isUtf8`, `maxLength`, `stringMaxLength`, `transcode` |
| `node:string_decoder` | `StringDecoder` |
| `node:stream` | `compose`, `Duplex`, `finished`, `getDefaultHighWaterMark`, `isDisturbed`, `PassThrough`, `pipeline`, `Readable`, `ReadableSource`, `setDefaultHighWaterMark` |
| `node:stream` | `StreamCompletion`, `StreamStage`, `Transform`, `Writable`, `WritableSink` |
| `node:stream/promises` | `finished`, `pipeline` |
| `node:stream/consumers` | `bytes`, `text` |
| `node:zlib` | `brotliCompress`, `brotliCompressSync`, `brotliDecompress`, `brotliDecompressSync`, `BrotliOptions`, `crc32`, `createBrotliCompress`, `createBrotliDecompress`, `createDeflate`, `createDeflateRaw` |
| `node:zlib` | `createGunzip`, `createGzip`, `createInflate`, `createInflateRaw`, `createUnzip`, `createZstdCompress`, `createZstdDecompress`, `deflate`, `deflateRaw`, `deflateRawSync` |
| `node:zlib` | `deflateSync`, `gunzip`, `gunzipSync`, `gzip`, `gzipSync`, `inflate`, `inflateRaw`, `inflateRawSync`, `inflateSync`, `unzip` |
| `node:zlib` | `unzipSync`, `ZlibOptions`, `zstdCompress`, `zstdCompressSync`, `zstdDecompress`, `zstdDecompressSync`, `ZstdOptions` |
