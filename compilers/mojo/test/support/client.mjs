// The driver for the clients of installed libraries. Their own runners compare the observations.
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { limitedAsync } from "./build.mjs";
import { buildLine, command } from "./command.mjs";
export { memoryCheck } from "./build.mjs";
import { environment } from "./environment.mjs";

// Libraries of this repository that another one names in its package.json. The driver installs common itself.
const libraries = { "@tsonic/globals-native": "modules/js/native" };
const root = new URL("../../../libs/", import.meta.resolve("@tsonic/host/build"));

function required(dependencies = {}) {
    return Object.keys(dependencies)
        .filter(name => name in libraries)
        .map(name => ({ name, tsonic: fileURLToPath(new URL(libraries[name], root)), fixture: true, direct: false }));
}

export async function runClient(folder, provider, options = []) {
    if (!isAbsolute(folder) || !isAbsolute(provider)) {
        throw new Error("Expected absolute paths for the client and its library");
    }
    const { name, version, dependencies } = JSON.parse(readFileSync(join(provider, "package.json"), "utf8"));
    environment(folder, [{ name, version, tsonic: provider, fixture: true }, ...required(dependencies)], {
        common: true,
    });
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["mojo"] }));
    const [start, ...args] = command;
    const emitted = await limitedAsync(start, [...args, "build"], folder);
    const built = emitted.code === 0 ? await limitedAsync(...buildLine(folder, emitted.out, options), folder) : emitted;
    if (built.code !== 0) {
        return { ok: false, code: "build", buildCode: built.code, output: built.out, errors: built.errors };
    }
    const app = join(folder, "app");
    const { code, out, errors } = await limitedAsync(app, [], folder, options);
    return { ok: true, code, output: out, errors, command: [app] };
}
