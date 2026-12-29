import { copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

// Stage the same dependencies the command resolves in an installed project.
// Keep a caller's package manifest and any SDK project it has already set up.
export function installExecutor(cwd) {
    const packages = join(cwd, "node_modules/@tsonic");
    for (const [name, path] of [
        ["csharp", "compilers/csharp"],
        ["common", "libs/common"],
        ["platform-csharp", "libs/platform/csharp"],
    ]) {
        const folder = join(packages, name);
        mkdirSync(folder, { recursive: true });
        copyFileSync(join(root, path, "package.json"), join(folder, "package.json"));
        if (name !== "csharp") {
            copyFileSync(join(root, path, "tsonic.json"), join(folder, "tsonic.json"));
            cpSync(join(root, path, "src"), join(folder, "src"), { recursive: true });
        }
    }
    const service = process.env.TSONIC_SERVICE;
    if (service) {
        cpSync(resolve(service), join(packages, "service"), { recursive: true });
    }
    const manifest = join(cwd, "package.json");
    if (!existsSync(manifest)) {
        const dependencies = { "@tsonic/common": "*", "@tsonic/csharp": "*" };
        writeFileSync(manifest, JSON.stringify({ private: true, dependencies }));
    }
}
