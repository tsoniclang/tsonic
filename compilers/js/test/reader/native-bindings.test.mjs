import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { libraryLinks, readLibraries } from "../../command/reader.mjs";
import { answerSteps } from "../../command/steps.mjs";

test("native exports keep their formal slots, owners and original identity through aliases", () => {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-binding-"));
    const source = join(folder, "index.js");
    const base = join(folder, "port.js");
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    writeFileSync(source, 'export {read as get, Port} from "./port.js";');
    writeFileSync(
        base,
        `
        throw Error("the reader must not run the module");
        export const read = (a = 1, ...rest) => a;
        class Base { constructor(key) {} size() {} }
        export class Port extends Base { static open(key, options = {}) {} }
    `,
    );
    const use = { folder, instance: "project", specifier: "./index.js", source, names: ["get", "Port"] };
    const uses = [use, { ...use, names: ["Port"] }];
    const inputs = new Set();
    const { modules, found } = readLibraries(folder, uses, [], inputs);
    assert.equal(modules.length, 1);
    assert.ok(inputs.has(source) && inputs.has(base));
    const steps = [...answerSteps(modules, found)].filter(step => step[0] === "binding");
    assert.deepEqual(
        steps.map(step => step.slice(2)),
        [
            [null, "get", "function", 2],
            [null, "Port", "class", 0],
            ["Port", "open", "static", 2],
            ["Port", "constructor", "constructor", 1],
            ["Port", "size", "method", 0],
        ],
    );
    const sites = steps
        .filter(step => step[4] !== "class")
        .map(([, id, , , form]) => ({ id, name: form, instance: "project", module: "wrapper.ts" }));
    const links = [...libraryLinks(folder, uses, sites, modules)];
    assert.deepEqual(
        links.map(([op, , form, , access, name]) => (op === "static" ? [op] : [form, access, name])),
        [
            ["native", "named", "get"],
            ["native", "named", "Port"],
            ["static"],
            ["native new", "named", "Port"],
            ["native", "object", "size"],
        ],
    );
    writeFileSync(base, "export function read(x) {}");
    assert.equal([...libraryLinks(folder, uses, sites, modules)][0][0], "refuse");
});

test("a noncallable export supplies no native function and a malformed program is refused", () => {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-binding-"));
    const source = join(folder, "plain.js");
    const uses = [{ folder, instance: "project", specifier: "./plain.js", source, names: ["read", "absent"] }];
    writeFileSync(source, "export const read = 3;");
    const read = () => readLibraries(folder, uses, [], new Set());
    assert.deepEqual(read().modules[0].bindings, []);
    writeFileSync(source, "export function read(");
    assert.equal(read().found[0].found, false);
});
