// The interface of the released compiler 0.2.0.
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { contract } from "../../bootstrap/project.mjs";
import { callAll, caseFolder } from "./emitted.mjs";

const dimensions = ["modules", "bytes", "nodes", "diagnostics", "depth", "work", "instances", "evaluationSteps", "evaluationFrames", "evaluationBytes"];

export async function released(directory) {
    const api = await import(pathToFileURL(join(resolve(directory), "dist/index.js")));
    return {
        check(project) { return outcomeOf(api, api.checkSource(build(api, project)), project); },
        async call(project, calls) {
            const output = emit(api, project, [...new Set(calls.map(row => row.call))]);
            if (output.project === null) return { failed: output.diagnostic.code + " " + output.diagnostic.message };
            const answer = await callAll(await store(output.project), calls);
            return { ...answer, calls: answer.calls?.map(row => ({ ...row, ...(faults[row.throws] === undefined ? {} : { throws: faults[row.throws] }) })) };
        },
    };
}

// Only these details have no counterpart in 0.2.0. Leave the original case intact for the comparison report.
export function comparableFields(content) {
    if (!content.refused) return content;
    const refused = content.refused.map(({ expectedSource, actualSource, reason, ...row }) => row);
    return { ...content, refused };
}

// A diagnostic names its module only by its path, and two modules can have the same one.
const marked = (path, position) => path === "" ? "" : position + ":" + path;
const unmarked = path => path === null ? null : path.replace(/^\d+:/, "");

// An error of 0.2.0 has the kind of the fault as its message. The language has a text for each kind now.
export const faults = {
    Bounds: "The index is out of range", ConversionRange: "The value does not fit the type", Overflow: "The result does not fit the type",
    ShiftRange: "The shift count is out of range", ZeroDivisor: "Division by zero",
};

// 0.2.0 knows these names only by import.
const imported = ["Atomic", "Error", "Guard", "Mutex", "Sequence", "Shared", "Task", "Weak"];
const bare = text => text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, " ");
const declares = (text, name) => new RegExp(`\\b(?:class|interface|type|function|const|let)\\s+${name}\\b|\\bimport\\b[^;]*\\b${name}\\b[^;]*;`).test(text);

// The import stands in front of the first line. `outcomeOf` takes its length off again.
const sourceOf = ({ text, bytes }) => text === undefined ? Buffer.from(bytes).toString() : text;

function header(row) {
    // The compilers themselves have their imports, and the places in a contract are those of its text.
    if (row.contract !== undefined) return "";
    const text = sourceOf(row);
    if (text === null) return "";
    const code = bare(text), names = imported.filter(name => new RegExp(`\\b${name}\\b`).test(code) && !declares(code, name));
    return names.length === 0 ? "" : `import { ${names.join(", ")} } from "tsonic/resources"; `;
}

function readied(row) {
    const added = header(row);
    return added === "" ? row : { ...row, bytes: Buffer.from(added + sourceOf(row)) };
}

// 0.2.0 has no array with brackets, no `Index`, no text of an error, no `for…of` and no `yield*`. Such a project has no reference.
const later = /\[|\bIndex\b|\.message\b|\bfor \(const \w+ of\b|\byield\s*\*/;
// A function that waits: a method, an arrow, a generator, and what they give. `async function name` is old.
const waiting = /\bAsyncSequence\b|\bfor await\b|\basync\s+(?!function\s+\w)\S|\basync\s*\*|[{};]\s*(?:static |private )?\*\w/;
// It has no operations of a text either: no templates, members or positions. A case with `+` for a text is in intended.mjs.
const textual = /`|\bPosition\b|\bstring\.|\bat16\(|\.(?:isEmpty|byteCount|characterCount)\b|\.(?:compare|contains|startsWith|endsWith|split|trim|upper|lower|toBytes|find|findLast)\(/;

// A pattern, also one that a finding is about, and what a program makes from one.
const patterned = /(?:[(,=:?&|<>{;]|\breturn)\s*\/|\bRegExp\b|\bRegExpMatch\b/;

function hasNewSyntax(text) { return [later, textual, waiting, patterned].some(row => row.test(text)); }

// It takes a function without a body in another form, which only the compilers themselves have here, as `contract`.
export function comparable({ modules, ambients = [], libraries = [] }) {
    return libraries.length === 0 && ambients.length === 0 && modules.every(row => !row.named && !row.form && (sourceOf(row) === null || !hasNewSyntax(bare(sourceOf(row)))));
}

export function build(api, { modules, roots, library, maps, limits, ambients = [], libraries = [] }) {
    if (libraries.length !== 0 || ambients.length !== 0 || modules.some(row => row.named || row.form)) {
        throw Error("0.2.0 has another form for functions without a body, no files for one target and no ambient modules");
    }
    const keys = new Map(modules.map(row => [row.instance + "\0" + row.module, api.moduleKey(row.instance, row.module)]));
    const key = ([instance, module]) => keys.get(instance + "\0" + module) ?? api.moduleKey(instance, module);
    const inputs = modules.map(readied).map((row, i) => api.projectSource(key([row.instance, row.module]), row.logical, marked(row.path, i), row.bytes, contract(api, key([row.instance, row.module]), row.contract)));
    const mappings = maps.map(([owner, specifier, target]) => api.mapModule(owner, specifier, key(target)));
    const ceilings = api.projectLimits(...dimensions.map(name => limits[name]));
    return library ? api.library(roots.map(key), inputs, mappings, ceilings, true)
        : api.application(key(roots[0]), inputs, mappings, ceilings, true);
}

function diagnosticOf(api, result, index, moduleOf, addedTo) {
    const related = Array.from({ length: api.relatedCount(result, index) }, (_, n) => ({
        module: moduleOf(api.relatedPath(result, index, n)), start: api.relatedStart(result, index, n) - addedTo(api.relatedPath(result, index, n)),
        end: api.relatedEnd(result, index, n) - addedTo(api.relatedPath(result, index, n)),
    }));
    const added = addedTo(api.diagnosticPath(result, index));
    return {
        code: api.diagnosticCode(result, index), module: moduleOf(api.diagnosticPath(result, index)),
        start: api.diagnosticStart(result, index) - added, end: api.diagnosticEnd(result, index) - added, related,
        expected: api.diagnosticExpected(result, index), actual: api.diagnosticActual(result, index),
        spelling: api.diagnosticSpelling(result, index), production: api.diagnosticProduction(result, index),
    };
}

function exportsOf(api, result, project) {
    if (!project.library) return ["main"];
    const program = api.checkedProgram(result), names = [];
    for (let root = 0; root < project.roots.length; root += 1) {
        for (let i = 0; i < api.entryCount(result); i += 1) {
            if (api.publicEntry(program, i, root) !== null) names.push(api.entryName(result, i));
        }
    }
    return names;
}

export function outcomeOf(api, result, project) {
    const paths = new Map(project.modules.map((row, i) => [marked(row.path, i), [row.instance, row.module]]));
    const added = new Map(project.modules.map((row, i) => [marked(row.path, i), header(row).length]));
    switch (api.outcomeKind(result)) {
        case "Accepted":
            return { accepted: exportsOf(api, result, project) };
        case "Rejected":
            return { refused: Array.from({ length: api.diagnosticCount(result) }, (_, i) => diagnosticOf(api, result, i, path => paths.get(path) ?? null, path => added.get(path) ?? 0)) };
        case "Limited":
            return { limited: { dimension: api.limitDimension(result), used: api.limitUsed(result), requested: String(api.limitRequested(result)) } };
        default:
            return { invalid: { code: api.inputIssue(result), field: api.inputField(result), instance: api.inputPackage(result),
                module: api.inputModule(result), path: unmarked(api.inputPath(result)) } };
    }
}

function emit(api, project, names) {
    const program = api.checkedProgram(api.checkSource(build(api, project)));
    return api.emitJavaScript(program, api.projectOptions([], names.map(name => api.compilerSelection(program, 0, name)), false, []));
}

async function store({ files, exports }) {
    const folder = await caseFolder();
    for (const file of files) await writeFile(join(folder, file.path), file.text);
    return { folder, exports };
}
