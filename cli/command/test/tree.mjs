import { lstat, readFile, readdir, readlink } from "node:fs/promises";
import { join } from "node:path";

// Every file, folder and link below a folder, or `null` if there is no folder.
export async function treeOf(folder) {
    const found = {};
    const visit = async path => {
        for (const name of (await readdir(join(folder, path))).sort()) {
            const inner = path === "" ? name : path + "/" + name,
                state = await lstat(join(folder, inner));
            if (state.isSymbolicLink()) {
                found[inner] = "link " + (await readlink(join(folder, inner)));
            } else if (!state.isDirectory()) {
                found[inner] = await readFile(join(folder, inner), "utf8");
            } else {
                found[inner + "/"] = "";
                await visit(inner);
            }
        }
    };
    try {
        await visit("");
    } catch (error) {
        if (error.code === "ENOENT") {
            return null;
        }
        throw error;
    }
    return found;
}
