// Each program in loans/ had one cause of a refused loan. It is compiled by Mojo and run.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { buildInstalled, emitInstalled } from "../command/installed.mjs";
import { limited } from "../support/build.mjs";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

const folder = new URL("loans/", import.meta.url);

// LOANS_PART=1/4 runs the second of four parts, so that the parts run side by side.
const [part, parts] = (process.env.LOANS_PART ?? "0/1").split("/").map(Number);

const programs = ["moves", "objects", "values"].flatMap(group =>
    readdirSync(new URL(group, folder)).map(name => [group, name]),
);
for (const [group, name] of programs.filter((_, index) => index % parts === part)) {
    const source = readFileSync(new URL(group + "/" + name, folder), "utf8");
    const library = source.includes('from "common:');
    // LOANS_LIBRARY=0 leaves out the programs that need the built command.
    const skip = library && process.env.LOANS_LIBRARY === "0";
    test(name.replace(/\.ts$/, "").replaceAll("-", " "), { skip }, async () => {
        if (library) {
            const app = await emitInstalled(name, { "main.ts": source });
            const result = limited(await buildInstalled(app, []), []);
            assert.equal(result.code, 0, result.errors);
            return;
        }
        const { files } = projectsOf({ source }).projects[0];
        // The line `// once: rest, clear` names methods that all applications share.
        const once = /^\/\/ once: (.*)$/m.exec(source);
        const code = files.map(file => file.text).join("\n");
        for (const method of once === null ? [] : once[1].split(", ")) {
            assert.equal([...code.matchAll(new RegExp(`def ${method}(_\\d+)?[(\\[]`, "g"))].length, 1, method);
        }
        // The line `// copies: 1` counts the copies of texts that the program needs.
        const copies = /^\/\/ copies: (\d+)$/m.exec(source);
        if (copies !== null) {
            assert.equal([...code.matchAll(/\.copy\(\)/g)].length, Number(copies[1]), "copies");
        }
        assert.equal(runOutput(files, name), "");
    });
}
