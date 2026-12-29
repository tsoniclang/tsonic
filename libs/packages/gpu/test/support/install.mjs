import { existsSync, globSync } from "node:fs";
import { cp, mkdir, readFile, writeFile, symlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

async function environment(project) {
    const command = process.env.GPU_MOJO ?? process.env.TSONIC_MOJO;
    if (!command) {
        return;
    }
    const lib = resolve(dirname(command), "../lib");
    const directories = [join(lib, "mojo"), ...globSync(join(lib, "python*/site-packages/modular/lib/mojo"))];
    const directory = directories.find(
        path => existsSync(join(path, "std.mojoc")) && existsSync(join(path, "max.mojoc")),
    );
    if (!directory) {
        throw new Error("The selected Mojo installation must provide MAX and std");
    }
    const env = join(project, ".pixi/envs/default");
    for (const path of ["bin", "conda-meta", "lib/mojo"]) {
        await mkdir(join(env, path), { recursive: true });
    }
    if (!existsSync(join(env, "bin/mojo"))) {
        await symlink(resolve(command), join(env, "bin/mojo"));
    }
    for (const name of ["std.mojoc", "max.mojoc"]) {
        const dest = join(env, "lib/mojo", name);
        if (!existsSync(dest)) {
            await symlink(join(directory, name), dest);
        }
    }
    await nativeRecords(project, root);
}

// Populate the fixture at the minimum supported native versions, without changing a real environment.
export async function nativeRecords(project, library) {
    const file = await readFile(join(library, "pixi.toml"), "utf8");
    for (const match of file.matchAll(/^([\w-]+)\s*=\s*"(?:==|>=)([\d.]+).*"$/gm)) {
        const [, name, version] = match;
        const path = join(project, ".pixi/envs/default/conda-meta", name + "-" + version + "-0.json");
        if (!existsSync(path)) {
            await writeFile(path, JSON.stringify({ name, version, depends: [] }), { flag: "wx" });
        }
    }
}

async function place(project, source) {
    const {
        name,
        files,
        version,
        private: internal,
    } = JSON.parse(await readFile(join(source, "package.json"), "utf8"));
    const destination = join(project, "node_modules", name);
    await mkdir(dirname(destination), { recursive: true });
    await mkdir(destination);
    const license = join(source, "LICENSE");
    const origin = internal && !existsSync(license) ? join(source, "../LICENSE") : license;
    await cp(origin, join(destination, "LICENSE"));
    for (const path of ["package.json", ...files]) {
        await cp(join(source, path), join(destination, path), { recursive: true });
    }
    return { name, version };
}

export async function install(project, targets = ["js", "mojo"]) {
    await place(project, process.env.TSONIC_COMMON ?? resolve(root, "../../common"));
    for (const target of targets) {
        if (target !== "js" && target !== "mojo") {
            throw new Error("Unsupported GPU target " + target);
        }
        await place(project, resolve(root, "../../platform/" + target));
    }
    await place(project, process.env.TSONIC_SIMD ?? resolve(root, "../simd"));
    const { name, version } = await place(project, root);
    const file = join(project, "package.json");
    if (!existsSync(file)) {
        await writeFile(file, JSON.stringify({ private: true, type: "module", dependencies: { [name]: version } }), {
            flag: "wx",
        });
    }
    if (targets.includes("mojo")) {
        await environment(project);
    }
}

if (import.meta.main) {
    if (process.argv.length !== 3) {
        throw new Error("Usage: node test/support/install.mjs PROJECT");
    }
    await install(resolve(process.argv[2]));
}
