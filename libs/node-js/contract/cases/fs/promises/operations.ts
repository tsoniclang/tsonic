import { startsWith } from "common:text";
import { constants, CopyOptions, GlobOptions, ReadDirectoryOptions, accessSync, chmodSync, chownSync, cpSync, globSync,
    lchownSync, lutimesSync, mkdirSync, readFileSync, readdirEntriesSync, readdirSync, readlinkSync, realpathSync, rmdirSync, statSync, symlinkSync,
    utimesSync, writeFileSync } from "node:fs";
import { access, appendFile, chmod, chown, cp, glob, lchown, link, lstat, lutimes, readlink, readdir, readdirEntries,
    rm, rmdir, stat, symlink, truncate, utimes } from "node:fs/promises";
import { stdout } from "node:process";

async function copyAndRemove(path: string): Task<void> {
    cpSync(path, "direct");
    await cp(path, "nested/file");
    if (readFileSync("nested/file", "utf8") !== "ABCD") throw new Error("cp");
    let options = new CopyOptions();
    options.force = false;
    options.errorOnExist = true;
    try { cpSync(path, "direct", options); throw new Error("overwriteSync"); }
    catch (error) { if (!error.message.startsWith("ERR_FS_CP_EEXIST")) throw move(error); }
    const existing = cp(path, "direct", options);
    try { await move(existing); throw new Error("overwrite"); }
    catch (error) { if (!error.message.startsWith("ERR_FS_CP_EEXIST")) throw move(error); }
    options.verbatimSymlinks = true;
    options.recursive = true;
    options.preserveTimestamps = true;
    cpSync("original", "sync-copy", options);
    await cp("original", "async-copy", options);
    if (readlinkSync("sync-copy/link") !== "sub/a.txt" || (await readlink("async-copy/one")) !== "sub/a.txt") {
        throw new Error("verbatim");
    }
    if (statSync("sync-copy/sub/a.txt").mtimeMs !== 456000.0 || (await stat("async-copy/sub/a.txt")).mtimeMs !== 456000.0) {
        throw new Error("timestamps");
    }
    options.dereference = true;
    const conflict = cp(path, "conflict", options);
    try { await move(conflict); throw new Error("conflict"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error); }
    let names = new ReadDirectoryOptions();
    names.recursive = true;
    if (readdirSync("nested", names).len() !== 1 || (await readdir("nested", names)).len() !== 1) throw new Error("names");
    if ((await readdirEntries("nested")).len() !== 1) throw new Error("entries");
    const matches = globSync("original/sub/*.txt");
    if (matches.len() !== 1 || matches[0] !== path) throw new Error("sync glob");
    let seen: int32 = 0;
    for await (const found of glob("original/sub/*.txt")) {
        if (found !== path) throw new Error("async glob");
        seen += 1;
    }
    if (seen !== 1) throw new Error("glob count");
    if (readdirSync("nested").len() !== 1 || readdirEntriesSync("nested").len() !== 1) throw new Error("nonrecursive");
    if (realpathSync("original/link") !== realpathSync(path)) throw new Error("resolved path");
    mkdirSync("nested/box");
    if (globSync("nested/**").len() !== 3 || globSync("nested/*/").len() !== 1) throw new Error("directory glob");
    let excluded = new GlobOptions();
    excluded.exclude = ["nested"];
    if (globSync("nested/**/*", excluded).len() !== 0) throw new Error("excluded prefix");
    symlinkSync("missing", "nested/dangling");
    await cp("nested/dangling", "dangling-copy");
    if (readlinkSync("dangling-copy") !== realpathSync("nested") + "/missing") throw new Error("retained link");
    await rm("dangling-copy");
    mkdirSync("empty");
    rmdirSync("empty");
    mkdirSync("empty");
    await rmdir("empty");
}

export async function main(): Task<void> {
    mkdirSync("original");
    mkdirSync("original/sub");
    const path = "original/sub/a.txt";
    writeFileSync(path, "ABC");
    accessSync(path);
    accessSync(path, constants.F_OK);
    await access(path);
    await access(path, constants.R_OK | constants.W_OK);
    chmodSync(path, 448);
    accessSync(path, constants.X_OK);
    chmodSync(path, 4096);
    try { accessSync(path, constants.X_OK); throw new Error("unexpected execute bit"); }
    catch (error) { if (!error.message.startsWith("EACCES")) throw move(error); }
    await chmod(path, 65535);
    await access(path, constants.X_OK);
    await chmod(path, 384);
    chownSync(path, -1, -1);
    await chown(path, -1, -1);
    await appendFile(path, "D");
    let data: uint8[] = [69, 70];
    await appendFile(path, move(data));
    if (readFileSync(path, "utf8") !== "ABCDEF") throw new Error("append");
    await truncate(path, 4);
    if (readFileSync(path, "utf8") !== "ABCD") throw new Error("truncate");
    await link(path, "original/hard");
    symlinkSync("sub/a.txt", "original/link", "file");
    if (readlinkSync("original/link") !== "sub/a.txt") throw new Error("link");
    await symlink("sub/a.txt", "original/one");
    await symlink("sub", "original/two", "dir");
    if ((await readlink("original/two")) !== "sub") throw new Error("readlink");
    lchownSync("original/link", -1, -1);
    await lchown("original/link", -1, -1);
    lutimesSync("original/link", 123.0, 456.0);
    if ((await lstat("original/link")).mtimeMs !== 456000.0) throw new Error("lutimesSync");
    await lutimes("original/link", 123.0, 789.0);
    if ((await lstat("original/link")).mtimeMs !== 789000.0) throw new Error("lutimes");
    utimesSync(path, -1.0, -1.0);
    if (statSync(path).mtimeMs < 1000000000000.0) throw new Error("negative time");
    await utimes(path, 123.0, 456.0);
    if ((await stat(path)).mtimeMs !== 456000.0) throw new Error("utimes");
    await copyAndRemove(path);
    stdout().write("operations\n");
}
