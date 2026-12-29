import { textOf as libraryText } from "../../bootstrap/statements.mjs";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { graphFiles } from "../project/graph-schema.mjs";
import { boundary } from "./boundary.mjs";
import { excerpt, positioned, textOf } from "./text.mjs";

const corpus = new URL("corpus/", import.meta.url);

// Default budgets of a case. An individual case can name tighter limits.
export const limits = {
    modules: 4096,
    bytes: 64 * 1024 * 1024,
    nodes: 4_000_000,
    diagnostics: 10_000,
    depth: 512,
    work: 500_000_000,
    instances: 100_000,
    evaluationSteps: 10_000_000,
    evaluationFrames: 256,
    evaluationBytes: 32 * 1024 * 1024,
};

const kinds = ["accepted", "refused", "limited", "invalid"];
const fields = new Set([
    ...kinds,
    "name",
    "source",
    "modules",
    "roots",
    "library",
    "maps",
    "limits",
    "cuts",
    "calls",
    "libraries",
    "statements",
    "ambient",
    "graph",
    "turn",
    "boundary",
    "refuseStart",
]);
const details = new Set([
    "code",
    "module",
    "at",
    "start",
    "end",
    "text",
    "related",
    "applications",
    "expected",
    "actual",
    "expectedSource",
    "actualSource",
    "spelling",
    "production",
    "reason",
]);

function complain(name, text) {
    throw new Error(name + ": " + text);
}

function moduleOf({ instance, module, logical = module, path = logical, text, bytes, form = false }, read) {
    const source = text === undefined ? null : textOf(text, read);
    return {
        instance,
        module,
        logical,
        path,
        form,
        text: source,
        bytes: source === null ? Buffer.from(bytes, "base64") : Buffer.from(source),
    };
}

// A row of `modules` is a module, or a module that is repeated with the position in its texts.
function rowsOf(row) {
    if (row.repeat === undefined) {
        return [row];
    }
    return Array.from({ length: row.times }, (_, i) => positioned(row.repeat, i));
}

// `ambient` has the ambient modules of each package. They stand in a list, which is the text of its settings.
function settingsOf(ambient) {
    return Object.entries(ambient).map(([instance, names]) => ({
        instance,
        module: "tsonic.json",
        names,
        text: JSON.stringify(names),
    }));
}

function* ambientOf({ instance, module, names, text }) {
    if (names.length === 0) {
        yield { instance, specifier: null, path: module, start: 0, end: text.length };
    }
    let start = 0;
    for (const specifier of names) {
        start = text.indexOf(JSON.stringify(specifier), start);
        const end = start + JSON.stringify(specifier).length;
        yield { instance, specifier, path: module, start, end };
        start = end;
    }
}

export function readerModules() {
    return graphFiles.map(([module, text]) => moduleOf({ instance: "reader", module, text }));
}

// The complete input of a case.
export function projectOf(content, read) {
    const modules =
        content.source === undefined
            ? content.modules.flatMap(rowsOf).map(row => moduleOf(row, read))
            : [
                  moduleOf(
                      {
                          instance: "app",
                          module: "entry",
                          logical: "entry.ts",
                          path: "src/entry.ts",
                          text: content.source,
                      },
                      read,
                  ),
              ];
    if (content.boundary) {
        modules.push(moduleOf(boundary));
    }
    if (content.turn) {
        modules.push(
            moduleOf({
                instance: "app",
                module: "turn",
                logical: "turn.ts",
                path: "src/turn.ts",
                text: `import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function later(): Task<void>;`,
            }),
        );
    }
    const maps = content.maps?.slice() ?? [];
    if (content.graph !== undefined) {
        if (content.graph !== true) {
            complain(content.name, "graph needs true");
        }
        for (const file of readerModules()) {
            if (modules.some(row => row.instance === file.instance && row.module === file.module)) {
                complain(content.name, "duplicate graph module reader/" + file.module);
            }
            modules.push(file);
        }
        maps.push(["app", "foreign", ["reader", "expose.ts"]]);
    }
    const settings = settingsOf(content.ambient ?? {});
    return {
        settings,
        ...(content.refuseStart ? { refuseStart: true } : {}),
        ambients: settings.flatMap(row => [...ambientOf(row)]),
        modules,
        roots: content.roots ?? [["app", "entry"]],
        library: content.library ?? false,
        maps,
        limits: { ...limits, ...content.limits },
        statements: content.statements ?? [],
        libraries: (content.libraries ?? []).map(row => ({ ...row, text: libraryText(row.items ?? []) })),
    };
}

function checkPlace(name, project, place) {
    const [instance, module] = place.module ?? project.roots[0];
    const text = [...project.modules, ...project.libraries, ...project.settings].find(
        row => row.instance === instance && row.module === module,
    )?.text;
    if (typeof text !== "string") {
        complain(name, "a place in a module without text");
    }
    if (excerpt(text, place.start, place.end) !== place.at) {
        complain(name, "wrong text at " + place.start);
    }
}

function checkCase(name, content, program) {
    for (const field of Object.keys(content)) {
        if (!fields.has(field)) {
            complain(name, "unknown field " + field);
        }
    }
    if (kinds.filter(kind => content[kind] !== undefined).length !== 1) {
        complain(name, "needs one expectation");
    }
    if ((content.source === undefined) === (content.modules === undefined)) {
        complain(name, "needs a source or modules");
    }
    for (const flag of ["turn", "boundary", "refuseStart"]) {
        if (content[flag] !== undefined && (content[flag] !== true || content.source === undefined)) {
            complain(name, flag + " needs true and a single source");
        }
    }
    if (content.refuseStart && (!content.turn || !content.boundary || !content.library)) {
        complain(name, "refuseStart needs a library with turn and boundary");
    }
    for (const dimension of [...(content.cuts ?? []), ...Object.keys(content.limits ?? {})]) {
        if (!Object.hasOwn(limits, dimension)) {
            complain(name, "unknown limit " + dimension);
        }
    }
    if (content.calls !== undefined) {
        if (content.accepted === undefined || !content.library) {
            complain(name, "calls need an accepted library");
        }
        if (!Array.isArray(content.calls) || content.calls.length === 0) {
            complain(name, "calls must be a nonempty list");
        }
    }
    for (const { call, evaluation, js } of content.calls ?? []) {
        if (js !== undefined) {
            if (
                !content.refuseStart ||
                js === null ||
                typeof js !== "object" ||
                Object.keys(js).length !== 1 ||
                !(Object.hasOwn(js, "gives") || typeof js.throws === "string")
            ) {
                complain(name, "js needs one result of a refused start");
            }
        }
        if (Array.isArray(content.accepted) && !content.accepted.includes(call)) {
            complain(name, "calls " + call + ", which is not in `accepted`");
        }
        if (evaluation !== undefined && evaluation !== "CONST03" && evaluation !== "CODE03") {
            complain(name, "unknown evaluation code " + evaluation);
        }
    }
    const project = projectOf(content, program);
    for (const row of content.refused ?? []) {
        for (const field of Object.keys(row)) {
            if (!details.has(field)) {
                complain(name, "unknown detail " + field);
            }
        }
        for (const place of [row, ...(row.related ?? []), ...(row.applications ?? [])]) {
            checkPlace(name, project, place);
        }
    }
}

const plain = text => typeof text === "string" || Array.isArray(text);

// A program stands in a file of its own: `<file>/<name>.ts` for a source, `<file>/<name>/<instance>/<module>.ts` for a module.
// One with repeated parts, with bytes that are no text or with two modules of one name stays in the JSON file.
function withPrograms(file, content, readSource, separate) {
    const read = path => readSource(file + "/" + content.name + path + ".ts");
    if (content.modules === undefined) {
        if (separate && plain(content.source)) {
            complain(content.name, "a program belongs in its file");
        }
        return content.source === undefined ? { ...content, source: read("") } : content;
    }
    const keys = new Set(content.modules.map(row => row.instance + "/" + row.module));
    const movable =
        keys.size > 0 && keys.size === content.modules.length && content.modules.every(row => plain(row.text));
    if (separate && movable) {
        complain(content.name, "a program belongs in its files");
    }
    const modules = content.modules.map(row =>
        row.text === undefined && row.bytes === undefined && row.repeat === undefined
            ? { ...row, text: read("/" + row.instance + "/" + row.module) }
            : row,
    );
    return { ...content, modules };
}

// All cases of a file with their full names.
async function readRules(folder, file, program) {
    const published = folder.href === corpus.href;
    const readSource = program ?? (path => readFileSync(new URL(path, folder), "utf8"));
    const names = new Set();
    const { rules } = JSON.parse(await readFile(new URL(file + ".json", folder), "utf8"));
    function read(written) {
        const name = file + ":" + written.name;
        if (names.has(name)) {
            complain(name, "second case with this name");
        }
        names.add(name);
        const content = withPrograms(file, written, readSource, program !== undefined || published);
        if (published && content.ambient === undefined) {
            const instances = content.modules?.flatMap(rowsOf).map(row => row.instance) ?? ["app"];
            content.ambient = Object.fromEntries([...new Set(instances)].map(instance => [instance, ["lang:all"]]));
        }
        checkCase(name, content, program);
        return { name, content };
    }
    return rules.map(({ rule, noRuntime, cases }) => ({ file, rule, noRuntime, cases: cases.map(read) }));
}

export async function readFileOfCases(folder, file) {
    return (await readRules(folder, file)).flatMap(row => row.cases);
}

export async function corpusRules(folder = corpus) {
    const paths = (await readdir(folder, { recursive: true })).map(path => path.replaceAll("\\", "/"));
    const files = paths
        .filter(path => path.endsWith(".json"))
        .map(path => path.slice(0, -5))
        .sort();
    // Both implicit module paths and explicit file references go through this read.
    const unread = new Set(paths.filter(path => path.endsWith(".ts")));
    function program(path) {
        const text = readFileSync(new URL(path, folder), "utf8");
        unread.delete(path);
        return text;
    }
    const rules = (await Promise.all(files.map(file => readRules(folder, file, program)))).flat();
    for (const path of unread) {
        complain(path, "no case has this program");
    }
    return rules;
}

// A choice is the name of a case, a file or a group. Without a choice all cases are read.
export async function readCases(choices = []) {
    const cases = (await corpusRules()).flatMap(row => row.cases);
    const selected = (name, choice) =>
        name === choice || name.startsWith(choice + ":") || name.startsWith(choice + "/");
    for (const choice of choices) {
        if (!cases.some(({ name }) => selected(name, choice))) {
            complain(choice, "no such case");
        }
    }
    return choices.length === 0 ? cases : cases.filter(({ name }) => choices.some(choice => selected(name, choice)));
}
