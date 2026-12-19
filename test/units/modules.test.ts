import assert from "node:assert/strict";
import { test } from "node:test";
import type { SourceProject } from "@tsonic/host";
import { accepted, entry, project, rejected } from "../e2e/project.ts";

type Provider = NonNullable<SourceProject["environment"]["providers"]>[number];
const sensor = {
    owner: "weather", specifier: "sensor", fileName: "/input/weather.d.ts",
    packageName: "@office/sensor", packageVersion: "2.4.0", subpath: "weather",
} satisfies Provider;

function offered(providers: readonly Provider[]) {
    const input = project('import { read } from "sensor"; export const data: string = read();');
    input.files.set(sensor.fileName, "export declare function read(): string;");
    input.files.set("/input/other.d.ts", "export declare function read(): number;");
    return { ...input, environment: { ...input.environment, providers } };
}

test("selection records the offered declaration, package and owner, not the visible spelling", () => {
    const program = accepted(offered([sensor]));
    const root = program.getSourceFile(entry);
    const source = program.getSourceFile(sensor.fileName);
    if (!root || !source) assert.fail("Expected both project and provider files");
    const specifier = program.ast.imports(root)[0];
    if (!specifier) assert.fail("Missing import");
    assert.ok(source === program.resolveModuleSourceFile(specifier));
    assert.deepEqual(program.document(source), { kind: "provided", ...sensor });
    assert.deepEqual(program.getCheckedModulePackage(specifier), {
        name: sensor.packageName, version: sensor.packageVersion, subpath: sensor.subpath,
    });
    assert.ok(rejected(offered([])).some(issue => issue.code === 2307));
});

test("conflicting providers cannot take another's specifier, package or document in either order", () => {
    for (const conflict of [
        sensor,
        { ...sensor, owner: "peer", fileName: "/input/other.d.ts", packageVersion: "3.0" },
        { ...sensor, specifier: "peer" },
        { ...sensor, specifier: "peer", fileName: "/input/other.d.ts" },
        { ...sensor, fileName: "/input/other.d.ts", subpath: "other" },
    ]) {
        for (const list of [[sensor, conflict], [conflict, sensor]]) {
            assert.ok(rejected(offered(list)).some(issue => issue.code === 100018));
        }
    }
});

test("different peer versions and different public submodules keep independent declarations", () => {
    for (const identity of [{ packageVersion: "3.0" }, { subpath: "distinct" }]) {
        const other = { ...sensor, ...identity, specifier: "peer", fileName: "/input/other.d.ts" };
        for (const list of [[sensor, other], [other, sensor]]) {
            const input = offered(list);
            input.files.set(entry, `
                import { read } from "sensor";
                import { read as sample } from "peer";
                export const message: string = read();
                export const value: number = sample();
            `);
            const program = accepted(input);
            for (const provider of list) {
                const source = program.getSourceFile(provider.fileName);
                if (!source) assert.fail(provider.fileName);
                assert.deepEqual(program.document(source), { kind: "provided", ...provider });
            }
        }
    }
});

test("language types, values and their real namespaces are resolved in the original file", () => {
    const source = 'import { int32 } from "@tsonic/types"; export const whole: int32 = int32(7);';
    accepted(project(source));
    assert.ok(rejected(project(source.replace("import {", "import type {"))).some(issue => issue.code === 1361));
    assert.ok(rejected(project(source + "type int32 = string;")).some(issue => issue.code === 2440));
    const replaced = offered([{ ...sensor, specifier: "@tsonic/types" }]);
    assert.ok(rejected(replaced).some(issue => issue.code === 100018));
});
