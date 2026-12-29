import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

// The package that a file belongs to.
export function packageOf(file) {
    for (let folder = dirname(file); ; folder = dirname(folder)) {
        const path = join(folder, "package.json");
        if (existsSync(path)) {
            const { name, version } = JSON.parse(readFileSync(path));
            if (relative(folder, file).startsWith("node-types" + sep)) {
                return { folder, name: name ?? "application", version: version ?? "0.0.0" };
            }
            if (name !== undefined && version !== undefined) {
                return { folder, name, version };
            }
        }
        if (folder === dirname(folder)) {
            return null;
        }
    }
}

// The `type` for a file: that of the nearest package.json, also of one without a name.
export function typeOf(file, inputs) {
    for (let folder = dirname(file); ; folder = dirname(folder)) {
        const path = join(folder, "package.json");
        if (existsSync(path)) {
            inputs?.add(path);
            return JSON.parse(readFileSync(path)).type;
        }
        if (folder === dirname(folder)) {
            return undefined;
        }
    }
}

// The place of a package from the folder of the application. It is part of the identity.
export const placeOf = (folder, application) => relative(application, folder).replaceAll("\\", "/");

// Two copies of one version in different places are two instances.
export const instanceOf = ({ name, version, place }) => name + "@" + version + (place === "" ? "" : ":" + place);

// The first folder upwards that is there. The output is not, before the first build.
export function present(folder) {
    while (!existsSync(folder)) {
        folder = dirname(folder);
    }
    return folder;
}

const lookup = `import { readFileSync } from "node:fs";
const found = name => { try { return import.meta.resolve(name); } catch { return null; } };
process.stdout.write(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(found)));`;

// The URL that Node finds for each name in a module of `folder`, or null. "import.meta.resolve" asks from its own module, and
// a text that Node evaluates is a module of the current folder. The new process has none of the conditions and hooks that this
// one was started with. No code of a package runs.
export function lookedUp(names, folder) {
    return query(lookup, names, folder);
}

export function query(script, input, folder) {
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    const { error, status, stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "--eval", script], {
        cwd: present(folder),
        env,
        input: JSON.stringify(input),
        encoding: "utf8",
        maxBuffer: 2 ** 26,
    });
    if (error !== undefined) {
        throw error;
    }
    if (status !== 0) {
        throw new Error("Node could not look up the native files.\n" + stderr);
    }
    return JSON.parse(stdout);
}

// A URL from Node can also point to a missing file or a directory.
export function executable(url) {
    if (!url?.startsWith("file:")) {
        return null;
    }
    const file = fileURLToPath(url);
    return statSync(file, { throwIfNoEntry: false })?.isFile() ? realpathSync(file) : null;
}
