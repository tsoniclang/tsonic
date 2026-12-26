import { textOf as libraryText } from "../../bootstrap/statements.mjs";
import { readdir, readFile } from "node:fs/promises";
import { boundary } from "./boundary.mjs";
import { excerpt, positioned, textOf } from "./text.mjs";

const corpus = new URL("corpus/", import.meta.url);

// The limits of the command of 0.2.0, except the number of diagnostics.
export const limits = {
    modules: 4096, bytes: 64 * 1024 * 1024, nodes: 4_000_000, diagnostics: 10_000, depth: 512, work: 500_000_000, instances: 100_000,
    evaluationSteps: 10_000_000, evaluationFrames: 256, evaluationBytes: 32 * 1024 * 1024,
};

const kinds = ["accepted", "refused", "limited", "invalid"];
const fields = new Set([...kinds, "name", "source", "modules", "roots", "library", "maps", "limits", "cuts", "calls",
    "libraries", "statements", "ambient", "turn", "boundary"]);
const details = new Set(["code", "module", "at", "start", "end", "text", "related", "applications", "expected", "actual", "expectedSource", "actualSource", "spelling", "production", "reason"]);

function complain(name, text) { throw new Error(name + ": " + text); }

function moduleOf({ instance, module, logical = module, path = logical, text, bytes, named, said, form = false }) {
    const source = text === undefined ? null : textOf(text);
    return {
        instance, module, logical, path, form, text: source, bytes: source === null ? Buffer.from(bytes, "base64") : Buffer.from(source),
        ...named !== undefined && { named, said: said === undefined ? source : textOf(said) },
    };
}

// A row of `modules` is a module, or a module that is repeated with the position in its texts.
function rowsOf(row) {
    if (row.repeat === undefined) return [row];
    return Array.from({ length: row.times }, (_, i) => Object.fromEntries(Object.entries(row.repeat).map(([field, text]) => [field, positioned(text, i)])));
}

// `ambient` has the ambient modules of each package. They stand in a list, which is the text of its settings.
function settingsOf(ambient) {
    return Object.entries(ambient).map(([instance, names]) => ({ instance, module: "tsonic.json", names, text: JSON.stringify(names) }));
}

function* ambientOf({ instance, module, names, text }) {
    let start = 0;
    for (const specifier of names) {
        start = text.indexOf(JSON.stringify(specifier), start);
        const end = start + JSON.stringify(specifier).length;
        yield { instance, specifier, path: module, start, end };
        start = end;
    }
}

// The complete input of a case.
export function projectOf(content) {
    const modules = content.source === undefined ? content.modules.flatMap(rowsOf).map(moduleOf)
        : [moduleOf({ instance: "app", module: "entry", logical: "entry.ts", path: "src/entry.ts", text: content.source })];
    if (content.boundary) modules.push(moduleOf(boundary));
    if (content.turn) modules.push(moduleOf({
        instance: "app", module: "turn", logical: "turn.ts", path: "src/turn.ts",
        text: "export declare function later(): Task<void>;",
        named: [{ name: "later", id: "turn#later", facts: { fails: false, reenters: false, thread: "program", requires: "nothing", inputs: [] } }],
    }));
    const settings = settingsOf(content.ambient ?? {});
    return {
        settings, ambients: settings.flatMap(row => [...ambientOf(row)]),
        modules, roots: content.roots ?? [["app", "entry"]], library: content.library ?? false, maps: content.maps ?? [],
        limits: { ...limits, ...content.limits }, statements: content.statements ?? [],
        libraries: (content.libraries ?? []).map(row => ({ ...row, text: libraryText(row.items ?? []) })),
    };
}

function checkPlace(name, project, place) {
    const [instance, module] = place.module ?? project.roots[0];
    const text = [...project.modules, ...project.libraries, ...project.settings].find(row => row.instance === instance && row.module === module)?.text;
    if (typeof text !== "string") complain(name, "a place in a module without text");
    if (excerpt(text, place.start, place.end) !== place.at) complain(name, "wrong text at " + place.start);
}

function checkCase(name, content) {
    for (const field of Object.keys(content)) if (!fields.has(field)) complain(name, "unknown field " + field);
    if (kinds.filter(kind => content[kind] !== undefined).length !== 1) complain(name, "needs one expectation");
    if ((content.source === undefined) === (content.modules === undefined)) complain(name, "needs a source or modules");
    for (const flag of ["turn", "boundary"]) {
        if (content[flag] !== undefined && (content[flag] !== true || content.source === undefined)) complain(name, flag + " needs true and a single source");
    }
    for (const dimension of [...content.cuts ?? [], ...Object.keys(content.limits ?? {})]) {
        if (!Object.hasOwn(limits, dimension)) complain(name, "unknown limit " + dimension);
    }
    if (content.calls !== undefined && (content.accepted === undefined || !content.library)) complain(name, "calls need an accepted library");
    for (const { call, evaluation } of content.calls ?? []) {
        if (Array.isArray(content.accepted) && !content.accepted.includes(call)) complain(name, "calls " + call + ", which is not in `accepted`");
        if (evaluation !== undefined && evaluation !== "CONST03" && evaluation !== "CODE03") complain(name, "unknown evaluation code " + evaluation);
    }
    const project = projectOf(content);
    for (const row of content.refused ?? []) {
        for (const field of Object.keys(row)) if (!details.has(field)) complain(name, "unknown detail " + field);
        for (const place of [row, ...row.related ?? [], ...row.applications ?? []]) checkPlace(name, project, place);
    }
}

// All cases of a file with their full names.
async function readRules(folder, file) {
    const names = new Set();
    const { rules } = JSON.parse(await readFile(new URL(file + ".json", folder), "utf8"));
    function read(content) {
        const name = file + ":" + content.name;
        if (names.has(name)) complain(name, "second case with this name");
        names.add(name);
        checkCase(name, content);
        return { name, content };
    }
    return rules.map(({ rule, noRuntime, cases }) => ({ file, rule, noRuntime, cases: cases.map(read) }));
}

export async function readFileOfCases(folder, file) {
    return (await readRules(folder, file)).flatMap(row => row.cases);
}

export async function corpusRules() {
    const files = (await readdir(corpus, { recursive: true })).filter(path => path.endsWith(".json"))
        .map(path => path.replaceAll("\\", "/").slice(0, -5)).sort();
    return (await Promise.all(files.map(file => readRules(corpus, file)))).flat();
}

// A choice is the name of a case, a file or a group. Without a choice all cases are read.
export async function readCases(choices = []) {
    const cases = (await corpusRules()).flatMap(row => row.cases);
    const selected = (name, choice) => name === choice || name.startsWith(choice + ":") || name.startsWith(choice + "/");
    for (const choice of choices) if (!cases.some(({ name }) => selected(name, choice))) complain(choice, "no such case");
    return choices.length === 0 ? cases : cases.filter(({ name }) => choices.some(choice => selected(name, choice)));
}
