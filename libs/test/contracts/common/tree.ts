import { startsWith } from "common:text";
import { CopyLinks, CopyPolicy } from "./fs/types";
import { CopyEntry, linkTarget, shouldCopy } from "./fs/tree";

function file(id: string, kind: uint8): CopyEntry {
    return new CopyEntry(id, kind, 420, [3, 4, 5, 6]);
}

function policy(force: boolean, fail: boolean): CopyPolicy {
    return new CopyPolicy(true, force, fail, true, new CopyLinks(false, false));
}

function refused(source: CopyEntry, target: CopyEntry | null, options: CopyPolicy, expected: string): void {
    try {
        shouldCopy(source, target, options);
    } catch (error) {
        if (!error.message.startsWith(expected)) {
            throw move(error);
        }
        return;
    }
    throw new Error("Expected copy refusal " + expected);
}

function checks(): boolean {
    const source = file("1:2", 8);
    const target = file("1:3", 8);
    if (shouldCopy(source, target, policy(false, false))) {
        throw new Error("skip");
    }
    if (!shouldCopy(source, target, policy(true, true))) {
        throw new Error("replace");
    }
    if (!shouldCopy(source, null, policy(false, true))) {
        throw new Error("new");
    }
    refused(source, file("1:2", 8), policy(true, false), "ERR_FS_CP_EINVAL:");
    refused(source, target, policy(false, true), "ERR_FS_CP_EEXIST:");
    refused(file("2:1", 4), target, policy(true, false), "ERR_FS_CP_DIR_TO_NON_DIR:");
    refused(source, file("2:1", 4), policy(true, false), "ERR_FS_CP_NON_DIR_TO_DIR:");
    refused(file("2:3", 1), null, policy(false, false), "ERR_FS_CP_FIFO_PIPE:");
    refused(file("2:3", 12), null, policy(false, false), "ERR_FS_CP_SOCKET:");
    if (linkTarget("/a/b", "../c", false) !== "/a/c") {
        throw new Error("relative");
    }
    if (linkTarget("/a/b", "../c", true) !== "../c") {
        throw new Error("verbatim");
    }
    if (linkTarget("/a/b", "/x/../y", false) !== "/x/../y") {
        throw new Error("absolute");
    }
    return true;
}

const checked = comptime(checks());

export function main(): void {
    if (!checked || !checks()) {
        throw new Error("copy policy");
    }
}
