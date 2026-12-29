import { CopyLinks, CopyPolicy, DirectoryPage } from "./fs/types";

function checks(): boolean {
    const policy = new CopyPolicy(true, false, true, false, new CopyLinks(false, true));
    if (!policy.recursive || policy.force || !policy.errorOnExist || policy.timestamps) {
        throw new Error("copy flags");
    }
    if (policy.links.follow || !policy.links.verbatim) {
        throw new Error("link flags");
    }

    let page = new DirectoryPage(["猫", "dir"], [8, 4]);
    const kinds = page.takeKinds();
    const names = page.takeNames();
    if (names.len() !== 2 || kinds.len() !== 2) {
        throw new Error("page count");
    }
    if (names[0] !== "猫" || kinds[0] !== 8 || names[1] !== "dir" || kinds[1] !== 4) {
        throw new Error("page pairs");
    }
    if (page.takeKinds().len() !== 0 || page.takeNames().len() !== 0) {
        throw new Error("second take");
    }

    try {
        new DirectoryPage(["bad"], []);
    } catch (error) {
        if (error.message !== "Directory names and kinds have different counts") {
            throw move(error);
        }
        return true;
    }
    throw new Error("unpaired entry");
}

const checked = comptime(checks());

export function main(): void {
    if (!checked || !checks()) {
        throw new Error("file contracts");
    }
}
