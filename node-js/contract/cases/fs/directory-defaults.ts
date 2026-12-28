import { lstatSync, mkdirSync, opendirSync, readdirEntriesSync, readdirSync, statSync, writeFileSync, MakeDirectoryOptions, ReadDirectoryEntriesOptions, ReadDirectoryOptions, StatOptions, Stats } from "node:fs";
import { lstat, mkdir, readdir, readdirEntries } from "node:fs/promises";
import { stdout } from "node:process";

const path = "opts-dir";

function checkPair(first: string, second: string): void {
    const direct = first === "a.txt" && second === "sub";
    const reversed = first === "sub" && second === "a.txt";
    if (!direct && !reversed) throw new Error("directory names mismatch");
}

function checkFile(stats: Stats): void {
    const value = stats.isFile();
    if (value !== true) throw new Error("expected regular file");
}

function checkWalk(names: Slice<string>): void {
    if (names.count !== 3) throw new Error("walk count");
    for (const name of names) if (name === "sub/a..b") return;
    throw new Error("walk relative name");
}

export async function main(): Task<void> {
    const file = "opts-dir/a.txt";
    const made = mkdirSync(path, new MakeDirectoryOptions());
    if (made !== null) throw new Error("mkdirSync expected null");
    const madeSub = await mkdir("opts-dir/sub", new MakeDirectoryOptions());
    if (madeSub !== null) throw new Error("mkdir expected null");
    writeFileSync(file, "payload");
    const names = readdirSync(path, new ReadDirectoryOptions());
    if (names.count !== 2) throw new Error("readdirSync count");
    checkPair(names[0], names[1]);
    const entries = readdirEntriesSync(path, new ReadDirectoryEntriesOptions());
    if (entries.count !== 2) throw new Error("readdirEntriesSync count");
    checkPair(entries[0].name, entries[1].name);
    const asyncNames = await readdir(path, new ReadDirectoryOptions());
    if (asyncNames.count !== 2) throw new Error("readdir count");
    checkPair(asyncNames[0], asyncNames[1]);
    const asyncEntries = await readdirEntries(path, new ReadDirectoryEntriesOptions());
    if (asyncEntries.count !== 2) throw new Error("readdirEntries count");
    checkPair(asyncEntries[0].name, asyncEntries[1].name);
    const statOptions = new StatOptions();
    const statResult = statSync(file, statOptions);
    if (statResult === null) throw new Error("statSync expected stats");
    checkFile(statResult);
    const lstatResult = lstatSync(file, statOptions);
    if (lstatResult === null) throw new Error("lstatSync expected stats");
    checkFile(lstatResult);
    const lstatPromiseResult = await lstat(file, statOptions);
    if (lstatPromiseResult === null) throw new Error("lstat expected stats");
    checkFile(lstatPromiseResult);
    let count = 0;
    for (const name of opendirSync("opts-dir/sub")) {
        count = count + 1;
    }
    if (count !== 0) throw new Error("subdir should be empty");
    writeFileSync("opts-dir/sub/a..b", "inside");
    let recursive = new ReadDirectoryOptions();
    recursive.recursive = true;
    const root = "opts-dir//sub/../";
    checkWalk(readdirSync(root, recursive));
    const children = await readdir(root, recursive);
    checkWalk(children);
    stdout().write("file-options ok\n");
}
