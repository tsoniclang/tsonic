import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// The real location of each package must see the same node_modules as the client.
export function installJavaScript(work, ...libraries) {
    const root = resolve(import.meta.dirname, "..");
    const cli = process.env.TSONIC_JS;
    const backend = cli ? resolve(cli, "../..") : resolve(root, "../compilers/js");
    for (const source of [backend, join(root, "platform/js"), join(root, "common"), ...libraries]) {
        const manifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
        const target = join(work, "node_modules", manifest.name);
        mkdirSync(target, { recursive: true });
        for (const file of ["package.json", ...manifest.files]) {
            cpSync(join(source, file), join(target, file), { recursive: true });
        }
    }
}
