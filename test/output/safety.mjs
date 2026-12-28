import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const runtime = fileURLToPath(new URL("../../src/runtime/", import.meta.url));
const marker = /\b(?:unsafe(?:_\w+)?|\w*(?:Unsafe|Untracked)\w*|external_call|llvm_intrinsic|uninitialized|bitcast|rebind)\b/g;

// Mask text without changing offsets. An ordinary string ends on its own line.
function code(line, state) {
    const result = line.split("");
    for (let i = 0; i < line.length;) {
        if (!state.quote && line[i] === "#") return result.slice(0, i).join("");
        if (!state.quote && !"'\"".includes(line[i])) { ++i; continue; }
        const opening = !state.quote;
        if (opening) state.quote = line.startsWith(line[i].repeat(3), i) ? line[i].repeat(3) : line[i];
        const boundary = line.startsWith(state.quote, i);
        const width = boundary ? state.quote.length : line[i] === "\\" ? 2 : 1;
        result.fill(" ", i, i + width);
        i += width;
        if (!opening && boundary) state.quote = "";
    }
    if (state.quote.length === 1) state.quote = "";
    return result.join("");
}

// A rule explains which representation is required. Only the boundary check below admits a use.
function required(path, word) {
    if (word === "bitcast") return 18;
    if (word === "external_call") {
        if (path === "numbers/number.mojo" || path === "numbers/remainder.mojo") return 28;
        return /^(?:async|sharing)\//.test(path) ? 27 : 21;
    }
    if (path === "storage/arm.mojo") return 10;
    if (path === "collections/map.mojo") return 25;
    if (path === "storage/object.mojo") return 16;
    if (/^async\/(inbox|pool|task)\.mojo$/.test(path)) return 17;
    if (path.startsWith("async/")) return 16;
    if (/^sharing\/(count|shared)\.mojo$/.test(path)) return 14;
    if (word === "unsafe_from_utf8") return path === "text/position.mojo" ? 19 : 20;
    if (word === "unsafe_swap_elements") return 8;
    if (word === "unsafe_value" || word === "unsafe_take") return 12;
    if (word === "unsafe_get" || word === "unsafe_subspan") return 11;
    if (/Origin|_origin_cast|_mut_cast|_ptr/.test(word)) return 7;
    if (/^unsafe_(?:alloc|free|memcpy|take_pointee|deinit_pointee|write|uninit_length|assume_init|forget)$/.test(word)) return 15;
    if (/^unsafe_(?:offset|bitcast|dangling)$|^uninitialized$/.test(word)) return 15;
    return null;
}

function admission(path, line, word, shipped) {
    // Numeric bitcast checks the width at specialization. It cannot change a pointer's type.
    if (word === "bitcast") return "checked";
    if (!shipped || word !== "external_call" || path !== "numbers/remainder.mojo") return "blocked";
    if (line === "from std.ffi import external_call" ||
        line === 'return external_call["fmod", Float64](left, right)') return "boundary";
    return "blocked";
}

export function inventory(path, source, shipped = false) {
    const found = [], state = { quote: "" };
    for (const [i, line] of source.split(/\r?\n/).entries()) {
        for (const match of code(line, state).matchAll(marker)) {
            const word = match[0], row = required(path, word);
            const status = admission(path, line.trim(), word, shipped);
            found.push({ path, line: i + 1, column: match.index + 1, word, row, status });
        }
    }
    return found;
}

export async function inspect(root, shipped = false) {
    const files = (await stat(root)).isDirectory() ? (await readdir(root, { recursive: true }))
        .filter(path => path.endsWith(".mojo")).sort().map(path => join(root, path)) : [root];
    const results = [];
    for (const file of files) {
        const name = relative(root, file).split(sep).join("/") || file;
        for (const entry of inventory(name, await readFile(file, "utf8"), shipped)) results.push(entry);
    }
    return results;
}

async function list(args) {
    console.log("source\tfile\tline\tcolumn\tname\trow\tstatus");
    for (const root of [runtime, ...args]) {
        for (const entry of await inspect(root, root === runtime)) {
            const { path, line, column, word, row, status } = entry;
            console.log([root, path, line, column, word, row ?? "unassigned", status].join("\t"));
            if (status === "blocked") process.exitCode = 1;
        }
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await list(process.argv.slice(2));
