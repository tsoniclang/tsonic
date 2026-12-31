import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./", import.meta.url));
export const printing = readFileSync(join(root, "console.tsonic.ts"), "utf8");
export const applications = [
    "background",
    "deep",
    "dispatch",
    "foreign",
    "guards",
    "holes",
    "lent",
    "mixed",
    "nulls",
    "primes",
    "weak",
];
assert.deepEqual(
    readdirSync(root, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort(),
    applications,
);

// Each entry names an accepted case of the rule exercised by the application.
export const applicationRules = new Map([
    [
        "guards",
        [
            "loans/origins/remaining-places:guard-with-a-private-permit",
            "loans/origins/remaining-places:extract-from-guarded-class",
            "loans/origins/remaining-places:interior-closed-number",
            "loans/origins/remaining-places:interior-remove-stored",
            "loans/origins/remaining-places:interior-class-exclusive",
            "loans/origins/remaining-places:class-direct-assign-long",
        ],
    ],
    ["primes", ["modules/projects/entries:private-helper-before-main"]],
    ["lent", ["modules/projects/entries:async-main"]],
]);

export function applicationFiles(name) {
    const folder = join(root, name);
    const files = { "console.ts": printing };
    for (const path of readdirSync(folder).sort()) {
        if (path.endsWith(".tsonic.ts")) {
            files[path.replace(/\.tsonic\.ts$/, ".ts")] = readFileSync(join(folder, path), "utf8");
        }
    }
    return files;
}

// The adapter gets only source files and arguments. An exception while building is a test failure.
export async function runApplication(name, runProgram) {
    const files = applicationFiles(name);
    const output = readFileSync(join(root, name, "expected.txt"), "utf8");
    const actual = await runProgram(files, []);
    assert.deepEqual(actual, { code: 0, output, errors: "" }, name);
}
