import { startsWith } from "common:text";
import { MakeDirectoryOptions, mkdirSync, writeFileSync, opendirSync, globSync, GlobOptions,
    readdirEntriesSync, ReadDirectoryEntriesOptions, linkSync, statfsSync, StatOptions, statSync, lstatSync } from "node:fs";
import { glob, opendir, mkdir, readdirEntries, lstat, stat, statfs } from "node:fs/promises";
import { stdout } from "node:process";

async function createTree(): Task<void> {
    let create = new MakeDirectoryOptions();
    create.recursive = true;
    const created = mkdirSync("tree/sub", create);
    if (created === null) throw new Error("missing first directory");
    if (await mkdir("tree/sub", create) !== null) throw new Error("duplicated directory");
    writeFileSync("tree/sub/a.txt", "abc");
    linkSync("tree/sub/a.txt", "tree/sub/b.txt");
    let listing = new ReadDirectoryEntriesOptions();
    listing.recursive = true;
    const entries = await readdirEntries("tree", listing);
    if (entries.len() !== 3 || readdirEntriesSync("tree", listing).len() !== 3) throw new Error("recursive listing");
}

export async function main(): Task<void> {
    await createTree();
    let seen: int32 = 0;
    for (const entry of opendirSync("tree/sub")) {
        if (!entry.isFile()) throw new Error("type");
        seen += 1;
        break;
    }
    for await (const entry of opendir("tree/sub")) {
        if (!entry.isFile()) throw new Error("task type");
        seen += 1;
        break;
    }
    if (seen !== 2) throw new Error("iteration");
    let options = new GlobOptions();
    options.cwd = "tree/sub";
    options.exclude = ["b.txt"];
    const found = globSync("*.txt", options);
    if (found.len() !== 1 || found[0] !== "a.txt") throw new Error("glob");
    for await (const name of glob("*.txt", move(options))) {
        if (name !== "a.txt") throw new Error("async glob");
        seen += 1;
    }
    if (seen !== 3) throw new Error("no async glob");
    let probe = new StatOptions();
    probe.throwIfNoEntry = false;
    if (statSync("absent", probe) !== null || lstatSync("absent", probe) !== null) throw new Error("absent sync");
    try {
        lstatSync("tree/sub/a.txt/absent", probe);
        throw new Error("lstatSync wrong parent was ignored");
    } catch (error) {
        if (!error.message.startsWith("ENOTDIR")) throw move(error);
    }
    try {
        await stat("tree/sub/a.txt/absent");
        throw new Error("stat wrong parent was ignored");
    } catch (error) {
        if (!error.message.startsWith("ENOTDIR")) throw move(error);
    }
    if (await lstat("absent", probe) !== null) throw new Error("absent");
    try {
        await lstat("tree/sub/a.txt/absent", probe);
        throw new Error("wrong parent was ignored");
    } catch (error) {
        if (!error.message.startsWith("ENOTDIR")) throw move(error);
    }
    const fs = await statfs("tree");
    if (fs.bsize <= 0 || fs.bsize !== statfsSync("tree").bsize) throw new Error("stats");
    stdout().write("directories\n");
}
