import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { applications, applicationFiles } from "../applications/run.mjs";
import { host } from "./inventory.ts";
import { checkTestImports } from "./rules.ts";

test("all relative test imports resolve to actual inputs of the test runners", () => {
    const supplied = new Set(host.map(file => "src/" + file));
    for (const name of applications) {
        for (const file of Object.keys(applicationFiles(name))) supplied.add("test/applications/" + name + "/" + file);
    }
    const paths = readdirSync("test", { recursive: true });
    checkTestImports(paths.map(path => "test/" + path.replaceAll("\\", "/")), supplied);
});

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

// Parts 13 to 18 took these names away. A reader finds them only where the differences from the released compiler are listed.
test("names that are gone stand only in the list of differences", () => {
    const gone = /tsonic\/(core|collections|resources)\b|\bprelude\b|\bFixedArray\b|\bFin\b/i, design = join("spec", "current", "HLD.md");
    const [before, differences, after] = readFileSync(join(root, design), "utf8").split(/^(?=## 1[12]\. )/m);
    for (const name of ["tsonic/core", "tsonic/collections", "tsonic/resources", "prelude", "FixedArray", "Fin<N>"]) {
        assert.ok(gone.test(name) && differences.includes("`" + name), name);
    }
    const found = pages.flatMap(page => (page === design ? before + after : readFileSync(join(root, page), "utf8")).split("\n")
        .filter(line => gone.test(line)).map(line => `${page}: ${line.slice(0, 120)}`));
    assert.deepEqual(found, []);
});

const lanePages = new Set([
    join("spec", "current", "GPU.md"),
    join("spec", "current", "lld", "25-kernels.md"),
    join("spec", "current", "lld", "26-wgsl.md"),
    join("docs", "handbook", "gpu", "groups.md"),
    join("docs", "handbook", "gpu", "values.md"),
]);

const vectorPages = new Set([
    join("spec", "current", "lld", "target-access", "29-simd.md"),
    join("docs", "handbook", "collections", "simd.md"),
]);

// Mask only hardware terminology. A note about a work lane on the same line must still fail.
function prose(page, line) {
    const text = line.replace(/`[^`]*`/g, "");
    if (vectorPages.has(page)) return text
        .replace(/\blane (?:type|width|order|zero|number|of [ab]|counts)\b|eight-lane\b/g, "")
        .replace(/\b(?:true|other|active|remaining|corresponding|integer|Rearrange|Select|all|add|its) lanes\b/g, "")
        .replace(/\b(?:each|every|a true|corresponding|reads one|last|in) lane\b|\blanes of\b/g, "")
        .replace(/\b(?:lane by$|^lane\. The numeric|the lane$|a lane from|number of lanes|lanes scalar|lane gives 255)\b/g, "")
        .replace(/\b(?:three lanes|two lanes write|any lanes are|takes a lane|lanes keep|Lane i reads)\b/g, "");
    if (!lanePages.has(page)) return text;
    return text.replace(/\b(?:wave[. ]lane|thread position, lane|lane(?= per \[wave\])|a thread's place in it is its lane)\b/gi, "")
        .replace(/\b(?:lane operations|lanes in index order|tail lanes|active lanes and subgroup size|narrow lanes)\b/gi, "")
        .replace(/\b(?:participating lanes receive|values in preceding lanes|lanes satisfy the condition|bit per lane|value from one lane)\b/gi, "")
        .replace(/for the current lane\b/g, match => line.includes("`at.wave.lane`") ? "" : match);
}

// The pages say what holds and what is built. Who decided it, when, and in which piece of work is in the history of the repository.
// The policy of the workspace is about work.
test("no page tells how the work on it was done", () => {
    const work = /\b(Codex|Jeswin|[AB]-\d{2,4}|[Ll]anes?|[Dd]rafts?|[Ee]stimates? of|estimated by|([Tt]his|next) PR|([Pp]roposed|[Aa]pproved|[Aa]greed|[Dd]ecided) (by [A-Z]|with [A-Z]|on \d)|before the clean-up)\b/;
    for (const note of ["agreed with X on 2026-12-23", "(A-478)", "Estimate of X", "not part of this PR", "the draft"]) assert.match(note, work);
    for (const page of lanePages) {
        assert.doesNotMatch(prose(page, "A wave lane may differ."), work);
        assert.match(prose(page, "A wave lane may differ. Assign this to another lane."), work);
        assert.match(prose(page, "Use two lanes for review."), work);
    }
    for (const page of vectorPages) {
        assert.doesNotMatch(prose(page, "Reduce in lane order."), work);
        assert.match(prose(page, "Reduce in lane order. Use two lanes for review."), work);
    }
    assert.match(prose("README.md", "A wave lane may differ."), work);
    const found = pages.filter(page => page !== join("docs", "architecture", "workspace-agent-policy.md"))
        .flatMap(page => readFileSync(join(root, page), "utf8").split("\n").filter(line => work.test(prose(page, line)))
            .map(line => `${page}: ${line.slice(0, 120)}`));
    assert.deepEqual(found, []);
});

test("the shared case inventory names every corpus file once", () => {
    const folder = join(root, "test", "cases", "corpus");
    const design = readFileSync(join(root, "spec", "current", "lld", "12-cases.md"), "utf8");
    const table = design.split("| Group and subject | Files |")[1].split("\n\n")[0];
    const named = table.split("\n").filter(line => line.startsWith("| `")).flatMap(line => {
        const [group, ...files] = [...line.matchAll(/`([^`]+)`/g)].map(match => match[1]);
        return files.map(file => join(group, file));
    });
    const actual = readdirSync(folder, { recursive: true }).filter(file => file.endsWith(".json"));
    assert.deepEqual(named.toSorted(), actual.toSorted());
});

// The tables of files in parts 10, 12 and 13, and in part 12 the one of `test/comparisons`. The files of `src` and `command` have tests of their own,
// and what is in the corpus stands in the part whose rules it shows.
test("the design names every file of the build, the launcher and the comparisons, and no other", () => {
    const lld = join("spec", "current", "lld"), part = file => readFileSync(join(root, lld, file), "utf8");
    const named = (text, folder) => text.split("\n").filter(line => /^\| `[^`|]+\.\w+`/.test(line)).filter(line => !line.includes("` in `tsonic-js` |"))
        .flatMap(line => [...line.split(" | ")[0].matchAll(/`([^`]+)`/g)].map(name => folder + name[1])).filter(name => !/[*<]/.test(name));
    const build = named(part("10-self-build.md"), "").filter(name => /^(bootstrap|scripts)\//.test(name));
    const [cases, projects] = part("12-cases.md").split("### Files");
    const launcher = part("13-modules.md").split("\n").filter(line => line.startsWith("| `launcher/")).flatMap(line => [...line.split(" | ")[0].matchAll(/`([^`]+)`/g)].map(name => name[1]));
    const filesInLauncher = readdirSync(join(root, "launcher"), { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
    assert.deepEqual(launcher.toSorted(), filesInLauncher.toSorted());
    const list = [...build, ...named(cases, "").filter(name => name.startsWith("test/cases/") || name.startsWith("test/cost/")), ...named(projects.split("###")[0], "test/comparisons/")];
    const files = ["bootstrap", "scripts", "test/cases", "test/comparisons", "test/cost"].flatMap(folder => readdirSync(join(root, folder), { recursive: true })
        .map(file => folder + "/" + file.replaceAll("\\", "/"))).filter(file => /\.(mjs|mts|ts|md)$|^bootstrap\/.*\.json$/.test(file) && !file.startsWith("test/cases/corpus/"));
    assert.deepEqual(list.toSorted(), files.toSorted());
});

test("every code of the compiler has a number of its own, a row in the handbook and a sentence in the command", () => {
    const issues = [...readFileSync("src/diagnostics/codes.ts", "utf8").matchAll(/^export const issue([A-Z]+\d+) = new [\w<>]+\("([A-Z]+\d+)", (\d+)\);$/gm)];
    assert.ok(issues.length > 100);
    assert.equal(issues.length, readFileSync("src/diagnostics/codes.ts", "utf8").split("export const issue").length - 1);
    for (const [, name, code] of issues) assert.equal(name, code);
    const twice = values => values.filter((value, position) => values.indexOf(value) !== position);
    assert.deepEqual([twice(issues.map(([, , code]) => code)), twice(issues.map(([, , , number]) => number))], [[], []]);
    const rows = new Set([...readFileSync("docs/handbook/reference/errors.md", "utf8").matchAll(/^\| `([A-Z]+\d+)` \| /gm)].map(row => row[1]));
    assert.deepEqual(issues.map(([, , code]) => code).filter(code => !rows.has(code)), []);
});

test("the command has a sentence for every code in the handbook, and no other", () => {
    const codes = [...readFileSync("docs/handbook/reference/errors.md", "utf8").matchAll(/^\| `([A-Z]+\d+)` \| /gm)].map(row => row[1]);
    const sentences = [...readFileSync("command/output/messages.ts", "utf8").matchAll(/^    "([A-Z]+\d+)", "[^"]/gm)].map(row => row[1]);
    assert.ok(codes.length > 100);
    assert.deepEqual(sentences.toSorted(), codes.toSorted());
});
