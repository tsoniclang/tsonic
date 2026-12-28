import {
    existsSync, mkdirSync, readFileSync, readlinkSync, renameSync, symlinkSync, writeFileSync
} from "node:fs";

function refused(from: string, to: string): void {
    try {
        renameSync(from, to);
    } catch (error) {
        if (error.message === "") throw new Error("missing failure detail");
        return;
    }
    throw new Error("rename should have failed");
}

export function run(root: string, replaceDirectory: boolean): void {
    const from = root + "/a-ü";
    const to = root + "/b-猫";
    writeFileSync(from, "before");
    writeFileSync(to, "replaced");
    refused("", to);
    refused(from, "");
    refused(from + "\x00", to);
    refused(from, to + "\x00");
    if (readFileSync(from, "utf8") !== "before" || readFileSync(to, "utf8") !== "replaced") {
        throw new Error("invalid input changed the files");
    }
    renameSync(from, to);
    if (existsSync(from) || readFileSync(to, "utf8") !== "before") throw new Error("replace");
    refused(from, to);
    if (existsSync(from) || readFileSync(to, "utf8") !== "before") throw new Error("repeat");
    symlinkSync(to, from);
    renameSync(from, root + "/link");
    if (existsSync(from) || readlinkSync(root + "/link") !== to || !existsSync(to)) throw new Error("link");
    directories(root, replaceDirectory);
}

function directories(root: string, replaceDirectory: boolean): void {
    const a = root + "/first";
    const b = root + "/second";
    const c = root + "/third";
    mkdirSync(a);
    writeFileSync(a + "/child", "x");
    renameSync(a, b);
    if (existsSync(a) || readFileSync(b + "/child", "utf8") !== "x") throw new Error("directory");
    mkdirSync(c);
    refused(c, b);
    if (!existsSync(c) || readFileSync(b + "/child", "utf8") !== "x") throw new Error("occupied");
    if (replaceDirectory) renameSync(b, c);
    else refused(b, c);
    const live = replaceDirectory ? c : b;
    if (existsSync(b) === replaceDirectory || readFileSync(live + "/child", "utf8") !== "x") {
        throw new Error("empty directory");
    }
}
