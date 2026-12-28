import { OpenOptions, openSync, readFileSync, writeFileSync, realpathSync, mkdirSync, symlinkSync } from "node:fs";
import { open } from "node:fs/promises";

function paths(root: string): void {
    mkdirSync(root + "/a");
    mkdirSync(root + "/b");
    mkdirSync(root + "/b/nested");
    symlinkSync("../b/nested", root + "/a/link");
    if (realpathSync(root + "/a/link/..") !== realpathSync(root + "/b")) throw new Error("link before parent");
    writeFileSync(root + "/a/item", "x");
    try { realpathSync(root + "/a/item/.."); }
    catch (error) {
        if (!error.message.startsWith("ENOTDIR")) throw move(error);
        return;
    }
    throw new Error("parent traversal past a file");
}

export async function run(root: string): Task<void> {
    paths(root);
    const path = root + "/cursor";
    writeFileSync(path, "abc");
    const file = openSync(path, new OpenOptions("r+"));
    let bytes: uint8[] = [7, 9];
    if (file.readSync(bytes, 2) !== 1 || bytes[0] !== 99 || bytes[1] !== 9) throw new Error("short read");
    if (file.readSync(bytes, null) !== 2 || bytes[0] !== 97) throw new Error("position changed");
    file.closeSync();
    file.closeSync();
    if (!file.isClosed()) throw new Error("close");
    const opened = await open(path, new OpenOptions("r+"));
    await opened.write("X", 1);
    await opened.truncate(2);
    await opened.sync();
    await opened.close();
    if (readFileSync(path, "utf8") !== "aX") throw new Error("write");
    try { await opened.read(null, 1); }
    catch (error) {
        if (!error.message.startsWith("EBADF")) throw move(error);
        return;
    }
    throw new Error("read after close");
}
