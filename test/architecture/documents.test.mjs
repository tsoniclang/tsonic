import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const pages = ["spec", "docs"].flatMap(folder => readdirSync(join(root, folder), { recursive: true }).map(file => join(folder, file)))
    .concat("README.md").filter(file => file.endsWith(".md"));
const textOf = page => readFileSync(join(root, page), "utf8").replace(/^```[\s\S]*?^```/gm, "");

// The name that GitHub gives to a heading.
const anchor = heading => heading.toLowerCase().replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[^\p{L}\p{N}\- _]/gu, "").trim().replace(/ /g, "-");

function anchorsOf(page) {
    const counts = new Map();
    return new Set(textOf(page).split("\n").filter(line => /^#+ /.test(line)).map(line => {
        const name = anchor(line.replace(/^#+ /, "")), count = counts.get(name) ?? 0;
        counts.set(name, count + 1);
        return count === 0 ? name : `${name}-${count}`;
    }));
}

// A statement stands on one page and the others refer to it, so each reference has to lead somewhere.
test("every link between the pages leads to a page and a section that exist", () => {
    const wrong = [];
    for (const page of pages) {
        for (const [, link] of textOf(page).matchAll(/\]\(([^)\s]+)\)/g)) {
            if (/^[a-z]+:/.test(link)) continue;
            const [path, section] = link.split("#"), target = path === "" ? page : join(dirname(page), path);
            if (!existsSync(join(root, target)) || section !== undefined && target.endsWith(".md") && !anchorsOf(target).has(section)) {
                wrong.push(`${page}: ${link}`);
            }
        }
    }
    assert.deepEqual(wrong, []);
});

test("the command has a sentence for every code in the handbook, and no other", () => {
    const codes = [...readFileSync("docs/handbook/errors.md", "utf8").matchAll(/^\| `([A-Z]+\d+)` \| /gm)].map(row => row[1]);
    const sentences = [...readFileSync("command/output/messages.ts", "utf8").matchAll(/^    "([A-Z]+\d+)", "[^"]/gm)].map(row => row[1]);
    assert.ok(codes.length > 100);
    assert.deepEqual(sentences.toSorted(), codes.toSorted());
});
