import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { runClient } from "../support/client.mjs";
import { environment } from "../support/environment.mjs";
import { buildCommand, command, folder, runBuilt } from "../support/command.mjs";

const shared = path => import(new URL("../../../cli/command/test/" + path, import.meta.resolve("@tsonic/host/build")));
const { checkContract } = await shared("contract.mjs");
const { launch } = await shared("cases.mjs");
const invented = await buildCommand("invented", "test/command/main.ts");
await checkContract((cwd, words, options) => launch(process.execPath, [invented], cwd, words, options), folder);

const { checkPackages } = await shared("packages.mjs");
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
// Common, platform and generated service sources that the settings of `new` and the driver request.
const newModules = 128;
// A library starts nothing and so needs no driver.
const libraryModules = 57;
checkPackages(folder, {
    name: "mojo",
    newModules,
    libraryModules,
    version,
    handbook: "mojo",
    next: "mojo build -I out/mojo out/mojo/start.mojo -o app",
    prepare: cwd => environment(cwd, [], { common: true }),
    command: (cwd, words) => launch(command[0], command.slice(1), cwd, words),
    start(cwd, output) {
        const result = runBuilt(cwd, output);
        return { code: result.code, output: result.out, errors: result.errors };
    },
});

const { shutdown } = await shared("shutdown.mjs");
for (const row of shutdown) {
    test("shutdown " + row.name, async () => {
        const at = join(folder, row.name);
        mkdirSync(join(at, "src"), { recursive: true });
        writeFileSync(join(at, "src/main.ts"), row.source);
        const result = await runClient(
            at,
            resolve(process.env.TSONIC_NODE_MOJO_ROOT ?? "../../libs/modules/node/native"),
        );
        assert.ok(result.ok, result.errors);
        assert.equal(result.code, row.code, result.errors);
        assert.equal(readFileSync(join(at, "trace"), "utf8"), row.trace);
        if (row.error) {
            assert.ok(result.errors.includes(row.error), result.errors);
        }
    });
}
