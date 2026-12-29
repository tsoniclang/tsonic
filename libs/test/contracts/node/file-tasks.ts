import { isEmpty } from "common:text";
import {
    access,
    appendFile,
    copyFile,
    cp,
    lstat,
    mkdir,
    readFile,
    readdir,
    readlink,
    rename,
    stat,
    symlink,
    truncate,
    writeFile,
} from "node:fs/promises";

export async function run(root: string): Task<void> {
    const source = root + "/src";
    const destination = root + "/out";
    await mkdir(source);
    let bytes: uint8[] = [0, 128, 255];
    await writeFile(source + "/first", move(bytes));
    await copyFile(source + "/first", source + "/second");
    await truncate(source + "/second", 2);
    const prefix = await readFile(source + "/second");
    if (prefix.len() !== 2 || prefix[0] !== 0 || prefix[1] !== 128) {
        throw new Error("owned write");
    }
    await writeFile(source + "/x", "猫");
    await appendFile(source + "/x", "α");
    await rename(source + "/x", source + "/y");
    await access(source + "/y");
    await cp(source + "/y", destination);
    if ((await readFile(destination, "utf8")) !== "猫α") {
        throw new Error("copy text");
    }
    await symlink("y", source + "/link");
    if ((await readlink(source + "/link")) !== "y") {
        throw new Error("link order");
    }
    const link = await lstat(source + "/link");
    const target = await stat(source + "/link");
    if (!link.isSymbolicLink() || !target.isFile()) {
        throw new Error("link stat");
    }
    const listed = await readdir(source);
    if (listed.len() !== 4) {
        throw new Error("directory count");
    }
    try {
        await rename(source + "/missing", destination);
    } catch (error) {
        if (error.message.isEmpty()) {
            throw move(error);
        }
        if ((await readFile(destination, "utf8")) !== "猫α") {
            throw new Error("failed rename");
        }
        return;
    }
    throw new Error("worker hid missing source");
}
