import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { applications, applicationFiles } from "../applications/run.mjs";
import { graphFiles } from "../project/graph-schema.mjs";
import { host } from "./inventory.ts";
import { checkTestImports } from "./rules.ts";

test("all relative test imports resolve to actual inputs of the test runners", () => {
    const supplied = new Set(host.map(file => "src/" + file));
    for (const [file] of graphFiles) supplied.add("test/project/reader/" + file);
    for (const name of applications) {
        for (const file of Object.keys(applicationFiles(name))) supplied.add("test/applications/" + name + "/" + file);
    }
    const paths = readdirSync("test", { recursive: true });
    // The imports of a case belong to its project.
    checkTestImports(paths.map(path => "test/" + path.replaceAll("\\", "/")).filter(path => !path.startsWith("test/cases/corpus/")), supplied);
});

const root = fileURLToPath(new URL("../../", import.meta.url));
const pages = ["spec", "docs", "launcher/readmes"].flatMap(folder => readdirSync(join(root, folder), { recursive: true }).map(file => join(folder, file)))
    .concat("README.md", "launcher/README.md", "test/comparisons/libraries/README.md").filter(file => file.endsWith(".md"));
const textOf = page => readFileSync(join(root, page), "utf8").replace(/^```[\s\S]*?^```/gm, "");

test("the compiler guide quotes the source files it links to", () => {
    const page = "docs/guide/compiler-source.md";
    const guide = readFileSync(join(root, page), "utf8");
    const compact = text => text.trim().replace(/\s+/g, " ");
    const files = [...guide.matchAll(/\]\((\.\.\/\.\.\/src\/[^)]+\.ts)\)/g)];
    const sources = files.map(([, file]) => compact(readFileSync(join(root, dirname(page), file), "utf8")));
    const examples = [...guide.matchAll(/^```ts\n([\s\S]*?)^```/gm)];
    assert.ok(examples.length > 0);
    for (const [, example] of examples) assert.ok(sources.some(source => source.includes(compact(example))), example);
});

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

test("retired names occur on no page", () => {
    // Only the exact public package specifier can contain the old standalone name.
    const retired = line => gone.test(line.replace(/(?<![\w:/.-])common:prelude(?![\w:/.-])/g, ""));
    const gone = /tsonic\/(core|collections|resources)\b|\bprelude\b|\bFixedArray\b|\bFin\b/i;
    for (const name of ["tsonic/core", "tsonic/collections", "tsonic/resources", "prelude", "FixedArray", "Fin<N>"]) {
        assert.ok(retired(name), name);
    }
    assert.equal(retired("`common:prelude`"), false);
    for (const line of ["common:prelude prelude", "other:prelude", "common:prelude/old", "xcommon:prelude"]) assert.ok(retired(line));
    const found = pages.flatMap(page => readFileSync(join(root, page), "utf8").split("\n")
        .filter(line => retired(line)).map(line => `${page}: ${line.slice(0, 120)}`));
    assert.deepEqual(found, []);
});

const lanePages = new Set([
    join("spec", "current", "GPU.md"),
    join("spec", "current", "lld", "25-kernels.md"),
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
        .map(file => folder + "/" + file.replaceAll("\\", "/"))).filter(file => /\.(mjs|mts|ts|md)$|^(?:bootstrap\/.*|test\/cost\/.*|test\/comparisons\/closure-results)\.json$/.test(file) && !file.startsWith("test/cases/corpus/"));
    assert.deepEqual(list.toSorted(), files.toSorted());
});

function declaredCodes(source) {
    const names = new Set(), numbers = new Set();
    for (const line of source.split("\n").filter(line => /^export const\b/.test(line))) {
        const row = /^export const issue([A-Z]+\d{2}) = new (?:Code<\w+>|DiagnosticCode)\("([A-Z]+\d{2})", (\d+)\);$/.exec(line);
        assert.ok(row, line);
        const [, name, code, number] = row;
        assert.equal(name, code, "mismatched code " + name);
        assert.ok(!names.has(code), "duplicate code " + code);
        assert.ok(!numbers.has(Number(number)), "duplicate number " + number);
        names.add(code);
        numbers.add(Number(number));
    }
    assert.ok(names.size > 0, "missing diagnostic declarations");
    return [...names];
}

// A code has a family of at least two letters. A01 and B02 identify design requirements.
// A range like OP01–03 includes both ends. Its second number belongs to the same family.
function specifiedCodes(documents) {
    const found = new Set();
    for (const page of documents) {
        // Exclude shell removal searches, link destinations, Unicode escapes and processor names.
        const rules = page.replace(/^```(?:sh|bash)\b[^]*?^```/gm, "").replace(/\]\([^)]+\)/g, "]")
            .replace(/\\u\{[\da-f]+\}/gi, "").replace(/\b(?:ARM|AMD)(?:32|64)\b/g, "");
        for (const [, family, low, high = low] of rules.matchAll(/\b([A-Z]{2,})(\d{2})\b(?:–(\d{2})\b)?/g)) {
            assert.ok(Number(high) >= Number(low), "backwards range " + family + low + "–" + high);
            for (let value = Number(low); value <= Number(high); value += 1) {
                found.add(family + String(value).padStart(2, "0"));
            }
        }
    }
    return found;
}

const declarations = readFileSync(join(root, "src/diagnostics/codes.ts"), "utf8");
const inputIssues = readFileSync(join(root, "src/diagnostics/input.ts"), "utf8");
const handbook = readFileSync(join(root, "docs/handbook/reference/errors.md"), "utf8");
const handbookCodes = [...handbook.matchAll(/^\| `([A-Z]+\d+)` \| /gm)].map(row => row[1]);

function compilerCodes() {
    const codes = declaredCodes(declarations);
    assert.ok(codes.length > 100);
    const inputs = new Set([...inputIssues.matchAll(/new InputIssue\("(IN\d{2})"/g)].map(row => row[1]));
    assert.ok(inputs.size, "missing input issue declarations");
    return [...codes, ...inputs];
}

test("every compiler and command diagnostic agrees with the current specification in both directions", () => {
    const current = pages.filter(page => page.startsWith(join("spec", "current") + "/"));
    const specified = specifiedCodes(current.map(page => readFileSync(join(root, page), "utf8")));
    const command = new Set();
    for (const file of readdirSync(join(root, "command"), { recursive: true })) {
        if (!file.endsWith(".ts")) continue;
        const source = readFileSync(join(root, "command", file), "utf8");
        for (const [, code] of source.matchAll(/"((?:SET|FILE)\d{2})"/g)) command.add(code);
    }
    assert.ok(command.size, "missing command diagnostics");
    assert.deepEqual([...compilerCodes(), ...command].sort(), [...specified].sort());
});

test("the handbook diagnostic rows match the compiler and its input issues in both directions", () => {
    assert.deepEqual(handbookCodes.toSorted(), compilerCodes().sort());
});

test("diagnostic coverage rejects missing and extra codes, a shortened range and incorrect declarations", () => {
    const codes = new Set(["CAP04", "OP01", "OP02", "OP03"]);
    assert.deepEqual(specifiedCodes(["CAP04, OP01–03"]), codes);
    assert.deepEqual(specifiedCodes(["CAP040 XCAP04 OP01–03"]), new Set(["XCAP04", "OP01", "OP02", "OP03"]));
    assert.deepEqual(specifiedCodes(["CAP04 OP01–02 DROP03"]), new Set(["CAP04", "OP01", "OP02", "DROP03"]));
    assert.deepEqual(specifiedCodes(["CAP04 OP01–CAP03"]), new Set(["CAP04", "OP01", "CAP03"]));
    assert.throws(() => specifiedCodes(["CAP04–02"]), /backwards range/);
    const code = 'export const issueCAP04 = new DiagnosticCode("CAP04", 9);';
    assert.throws(() => declaredCodes(code.replace('"CAP04"', '"CAP03"')), /mismatched code CAP04/);
    assert.throws(() => declaredCodes(code + "\n" + code.replace("9", "10")), /duplicate code CAP04/);
    assert.throws(() => declaredCodes(code + "\n" + code.replaceAll("CAP04", "CAP03")), /duplicate number 9/);
});

test("the command has a sentence for every code in the handbook, and no other", () => {
    const sentences = [...readFileSync("command/output/messages.ts", "utf8").matchAll(/^    "([A-Z]+\d+)", "[^"]/gm)].map(row => row[1]);
    assert.deepEqual(sentences.toSorted(), handbookCodes.toSorted());
});
