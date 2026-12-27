import { readFileSync } from "node:fs";
import { environment } from "./support/environment.mjs";
import { buildCommand, command, folder, runBuilt } from "./support/command.mjs";

const shared = path => import(new URL("../test/cases/command/" + path, import.meta.resolve("@tsonic/host/build")));
const { checkContract } = await shared("contract.mjs");
const { launch } = await shared("cases.mjs");
const invented = await buildCommand("invented", "test/command/main.ts");
await checkContract((cwd, words, options) => launch(process.execPath, [invented], cwd, words, options), folder);

const { checkPackages } = await shared("packages.mjs");
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
checkPackages(folder, {
    name: "mojo", version, handbook: "mojo",
    next: "mojo build -I out/mojo out/mojo/start.mojo -o app",
    prepare: cwd => environment(cwd),
    command: (cwd, words) => launch(command[0], command.slice(1), cwd, words),
    start(cwd, output) {
        const result = runBuilt(cwd, output);
        return { code: result.code, output: result.out, errors: result.errors };
    },
});
