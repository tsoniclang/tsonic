import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { packagePaths } from "../architecture/packages.mjs";
import { fileURLToPath } from "node:url";

const runtime = fileURLToPath(new URL("../../runtime/", import.meta.url));
const marker =
    /\b(?:unsafe(?:_\w+)?|\w*(?:Unsafe|Untracked)\w*|external_call|llvm_intrinsic|uninitialized|bitcast|rebind(?:_var)?)\b/g;

// Mask text without changing offsets. An ordinary string ends on its own line.
function code(line, state) {
    const result = line.split("");
    for (let i = 0; i < line.length;) {
        if (!state.quote && line[i] === "#") {
            return result.slice(0, i).join("");
        }
        if (!state.quote && !"'\"".includes(line[i])) {
            ++i;
            continue;
        }
        const opening = !state.quote;
        if (opening) {
            state.quote = line.startsWith(line[i].repeat(3), i) ? line[i].repeat(3) : line[i];
        }
        const boundary = line.startsWith(state.quote, i);
        const width = boundary ? state.quote.length : line[i] === "\\" ? 2 : 1;
        result.fill(" ", i, i + width);
        i += width;
        if (!opening && boundary) {
            state.quote = "";
        }
    }
    if (state.quote.length === 1) {
        state.quote = "";
    }
    return result.join("");
}

// A rule explains which representation is required. Only the boundary check below admits a use.
function required(path, word, owner) {
    if (word === "unsafe_take_allocation" || word === "unsafe_leak") {
        return path === "storage/place.mojo" && owner === "_makeconstant" ? 15 : null;
    }
    if (word === "unsafe_write_move_from") {
        return path === "storage/slots.mojo" && (owner === "transferslots" || owner === "slideslots") ? 15 : null;
    }
    if (word === "bitcast") {
        return 18;
    }
    if (word === "external_call") {
        if (path === "numbers/number.mojo" || path === "numbers/remainder.mojo") {
            return 28;
        }
        return /^(?:async|sharing)\//.test(path) ? 27 : 21;
    }
    if (/^unsafe_(?:from_address|address_space_cast|gather|load|store)$|^llvm_intrinsic$/.test(word)) {
        return 21;
    }
    if (word === "rebind" || word === "rebind_var") {
        return 18;
    }
    if (word === "unsafe_stack_allocation") {
        return 15;
    }
    if (path === "storage/arm.mojo") {
        return 10;
    }
    if (path === "collections/map.mojo") {
        return 25;
    }
    if (path === "storage/object.mojo") {
        return 16;
    }
    if (/^async\/(inbox|pool|task)\.mojo$/.test(path)) {
        return 17;
    }
    if (path.startsWith("async/")) {
        return 16;
    }
    if (/^sharing\/(count|shared)\.mojo$/.test(path)) {
        return 14;
    }
    if (word === "unsafe_from_utf8") {
        return path === "text/position.mojo" ? 19 : 20;
    }
    if (word === "unsafe_swap_elements") {
        return 8;
    }
    if (word === "unsafe_value" || word === "unsafe_take") {
        return 12;
    }
    if (word === "unsafe_get" || word === "unsafe_subspan") {
        return 11;
    }
    if (/Origin|_origin_cast|_mut_cast|_ptr/.test(word)) {
        return 7;
    }
    if (
        /^unsafe_(?:alloc|free|memcpy|take_pointee|deinit_pointee|write|uninit_length|assume_init|forget)$/.test(word)
    ) {
        return 15;
    }
    if (/^unsafe_(?:offset|bitcast|dangling)$|^uninitialized$/.test(word)) {
        return 15;
    }
    return null;
}

// Row 22 is a single projection with an unchanged origin. A matching word alone,
// or the same function in generated or package code, grants nothing.
function acknowledgedLine(path, lines, shipped) {
    if (!shipped || path !== "collections/slice.mojo") {
        return -1;
    }
    const head = "def acknowledgedindex[T: AnyType, o: Origin](view: Span[T, o], at: Int) -> ref[o] T:";
    const start = lines.indexOf(head);
    if (start < 0 || lines.lastIndexOf(head) !== start) {
        return -1;
    }
    let body = start + 1;
    while (lines[body]?.startsWith("    #")) {
        ++body;
    }
    if (lines[body] !== "    return view.unsafe_get(at)") {
        return -1;
    }
    return body;
}

export function inventory(path, source, shipped = false) {
    const found = [],
        state = { quote: "" };
    const lines = source.split(/\r?\n/);
    const acknowledged = acknowledgedLine(path, lines, shipped);
    let owner;
    for (const [i, line] of lines.entries()) {
        const sourceLine = code(line, state);
        // The line that closes the head of a function belongs to it.
        if (/^[^\s)]/.test(sourceLine)) {
            owner = /^def (\w+)/.exec(sourceLine)?.[1];
        }
        for (const match of sourceLine.matchAll(marker)) {
            const word = match[0];
            const index = i === acknowledged && word === "unsafe_get";
            const row = index ? 22 : required(path, word, owner);
            // Numeric bitcast checks the width at specialization.
            const status = index ? "boundary" : word === "bitcast" ? "checked" : "blocked";
            found.push({ path, line: i + 1, column: match.index + 1, word, row, status });
        }
    }
    return found;
}

export async function inspect(root, shipped = false) {
    const files = (await stat(root)).isDirectory()
        ? (await readdir(root, { recursive: true }))
              .filter(path => path.endsWith(".mojo"))
              .sort()
              .map(path => join(root, path))
        : [root];
    const results = [];
    for (const file of files) {
        const name = relative(root, file).split(sep).join("/") || file;
        for (const entry of inventory(name, await readFile(file, "utf8"), shipped)) {
            results.push(entry);
        }
    }
    return results;
}

async function list(args) {
    console.log("source\tfile\tline\tcolumn\tname\trow\tstatus");
    for (const root of [runtime, ...args]) {
        for (const entry of await inspect(root, root === runtime)) {
            const { path, line, column, word, row, status } = entry;
            console.log([root, path, line, column, word, row ?? "unassigned", status].join("\t"));
            if (status === "blocked") {
                process.exitCode = 1;
            }
        }
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await list(process.argv.slice(2));
}

const boundaries = [
    "| Mojo | row 21: device, graphics card, declared C call | as in Rust |",
    "| Mojo | row 22: unsafe(() => xs[i]) | as in Rust |",
    "| Mojo | row 27: threads, sleeping locks, events | one small part for the calls to the system |",
    "| Mojo | row 28: fmod | one declared call with numbers only |",
];

export function exceptionsMatch(text) {
    const actual = text.split(/\r?\n/).filter(l => l.startsWith("| Mojo |"));
    return actual.length === boundaries.length && actual.every((label, i) => label === boundaries[i]);
}

function collect(counts, area, path, source) {
    const lines = source.split(/\r?\n/);
    for (const row of inventory(path, source, area === "runtime")) {
        if (row.status !== "blocked") {
            continue;
        }
        if (row.row === null) {
            throw new Error(`Unclassified ${path}:${row.line} ${row.word}`);
        }
        const text = lines[row.line - 1].trim().replaceAll("\t", " ");
        const key = [area, path, row.row, row.word, text].join("\t");
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
}

async function directory(counts, area, root, prefix) {
    const names = await readdir(root, { recursive: true });
    for (const path of names.filter(name => name.endsWith(".mojo"))) {
        collect(counts, area, prefix + path.split(sep).join("/"), await readFile(join(root, path), "utf8"));
    }
}

export async function outstanding(files, packages) {
    const counts = new Map();
    await directory(counts, "runtime", runtime, "");
    for (const folder of ["host", "reader", "command", "build"]) {
        await directory(counts, "helper", resolve(folder), folder + "/");
    }
    for (const path of (await readdir("src", { recursive: true })).filter(name => name.endsWith(".ts"))) {
        const source = await readFile(join("src", path), "utf8");
        const literals = [...source.matchAll(/"([^"\n]*)"/g)].map(m => m[1]);
        collect(counts, "writer", path.split(sep).join("/"), literals.join("\n"));
    }
    for (const file of files) {
        collect(counts, "output", file.path, file.text);
    }
    if (packages) {
        for (const { name: pkg } of await packagePaths(packages)) {
            await directory(counts, "package", join(packages, pkg, "src"), pkg + "/src/");
        }
    }
    const groups = new Map();
    for (const [key, count] of [...counts].sort()) {
        const [area, path, row, word, text] = key.split("\t");
        const file = [area, path, row].join("\t");
        // A compile-time cast needs its own review of the exact operand.
        if (area === "runtime" && word === "unsafe_mut_cast" && text.startsWith("comptime ")) {
            groups.set(key, { file, sites: [[word, text, count]] });
            continue;
        }
        if (!groups.has(file)) {
            groups.set(file, { file, sites: [] });
        }
        groups.get(file).sites.push([word, text, count]);
    }
    return [...groups.values()].map(({ file, sites }) => file + "\t" + JSON.stringify(sites));
}
