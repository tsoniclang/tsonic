import assert from "node:assert/strict";
import { test } from "node:test";
import { build, exercise } from "../support/project.mjs";
import { built, project } from "../support/packages.mjs";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

// The ways in which packages of npm write what they export: the format of the types, the format of the file, and `exports`.
// Each package is called through the command.

const common = (types, code, manifest = {}) => ({
    manifest: { main: "index.js", types: "index.d.ts", ...manifest },
    files: { "index.d.ts": types, "index.js": code },
});
const module = (types, code, manifest = {}) =>
    common(types, code, { type: "module", exports: "./index.js", ...manifest });
const packages = {
    first: common("export function say(): string;", "exports.say = () => 'common';"),
    second: module("export function say(): string;", "export const say = () => 'module';"),
    nested: {
        manifest: { type: "module", exports: { "./part": "./part.js" } },
        files: {
            "part.d.ts": "export function speak(): string;",
            "part.js": "export const speak = () => 'part';",
        },
    },
};

test("a named export keeps the runtime format and package subpath", () => {
    const output = built(
        packages,
        `
        import { say as one } from "first";
        import { say as two } from "second";
        import { speak } from "nested/part";
        export function go(): string { return one() + two() + speak(); }
    `,
        ["go"],
    );
    exercise(output, 'assert.equal(api.go(), "commonmodulepart");');
});

const refused = (source, reject) =>
    built(
        {
            ...packages,
            "only-types": {
                manifest: { types: "index.d.ts" },
                files: {
                    "index.d.ts":
                        "export interface Settings { deep?: boolean } export declare function make(): string;",
                },
            },
        },
        source + " export function main(): void { }",
        null,
        { reject },
    );

test("a package that has only types gives its types, and no function", () => {
    const only = 'import { make } from "only-types"; export function run(): string { return make(); }';
    refused(only, /make.*the package has only types, and no file that Node can load/);
    built(
        {
            "only-types": {
                manifest: { types: "index.d.ts" },
                files: { "index.d.ts": "export interface Settings { deep?: boolean }" },
            },
        },
        'import type { Settings } from "only-types"; export function run(value: Settings): boolean { return value.deep ?? false; }',
        ["run"],
    );
});

test("a package that is installed without anything for a name is not called missing", () => {
    refused(
        'import { a } from "nested"; import { b } from "no-such/part";',
        /The package nested is installed, but it has no code or types for the name nested\.[^]*No installed package provides the name no-such\/part\./,
    );
});

test("a name that no package provides is LINK07 with its reason", () => {
    const cwd = project();
    for (const name of ["sample:clock", "sample:noSuchModule", "acme:part"]) {
        writeFileSync(join(cwd, "main.ts"), `import { Date } from "${name}"; export function main(): void { }`);
        const { stderr } = build(cwd, {}, 1);
        assert.match(
            stderr,
            new RegExp(
                `LINK07 "${name}".*No installed package provides the name ${name}\\. A package does with the name ${name.split(":")[0]}: in`,
            ),
        );
        assert.doesNotMatch(stderr, /@tsonic/);
    }
});
