// LLD 8, Managed output checks. A provider cannot relax these checks.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const restricted = [
    "Unsafe", "MemoryMarshal", "CollectionsMarshal", "Marshal", "GCHandle", "NativeMemory",
    "NativeLibrary", "DllImport", "LibraryImport", "UnmanagedCallersOnly", "UnscopedRef"
];
const names = new RegExp("\\b(?:" + restricted.join("|") + ")(?:Attribute)?\\b", "u");
const raw = /(?<!@)\bunsafe\b|\bfixed\s*\(|\bdelegate\s*\*|\b(?:AsPointer|PointerToString|WithAllowUnsafe)\s*\(|<AllowUnsafeBlocks>\s*true/i;
const escape = /\\(?:u([\da-f]{4})|U([\da-f]{8}))/gi;

function decode(text) {
    return text.replace(escape, (_, a, b) => String.fromCodePoint(parseInt(a || b, 16)));
}

// Templates contain C# inside quoted strings. Inspect their literal text too.
// Keep the exact old source lines until their producing mechanisms disappear.
function template(path, rows) {
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const [i,line] of lines.entries()) {
        const body = line.trim();
        if (path === "src/printer/symbol.ts" && body === "lines.add(`    [global::System.Runtime.InteropServices.UnmanagedCallersOnly(EntryPoint = ${quoted(name)},`);"
            && lines[i+1]?.trim() === "lines.add(\"        CallConvs = new[] { typeof(global::System.Runtime.CompilerServices.CallConvCdecl) })]\");") continue;
        if (!body || body.startsWith("//")) continue;
        const text = decode(body);
        if (names.test(text) || raw.test(text)) rows.push(path + "\t" + body);
    }
}

export function remaining() {
    const rows = [];
    for (const parent of ["src/printer", "src/runtime", "src/project"]) {
        for (const file of readdirSync(parent, { recursive: true })) {
            if (/\.(?:cs|ts)$/.test(file)) template(join(parent,file).replaceAll("\\","/"),rows);
        }
    }
    for (const file of ["command/setup.ts", "scripts/pattern-reader.mjs", "scripts/target.mjs", "test/support/project.mjs"]) {
        template(file,rows);
    }
    return rows.sort();
}

// The emitter writes escaped C# literals. A user string, including the
// text of an import or of this compiler itself, is data. Keep the code of
// interpolations visible. Unrecognised literal forms fail closed.
const token = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
export function inspectManaged(file, source) {
    const code = source.replace(token, (literal, at) => {
        if (source[at-1] === "$" || source.slice(at-2,at) === "@$") return literal;
        return literal.replace(/[^\n]/g, " ");
    });
    const text = decode(code);
    const hit = names.exec(text) || raw.exec(text);
    if (!hit) return;
    const line = text.slice(0,hit.index).split("\n").length;
    throw new Error(file + ":" + line + " forbidden in managed C# " + hit[0]);
}

const inventory = new URL("./remaining.tsv", import.meta.url);
export function previous() {
    return readFileSync(inventory, "utf8").split("\n").filter(Boolean);
}

// Only the separate C entry file can contain the approved attribute.
// Match its entire three-line bridge including the ABI and forwarding call.
const scalar = "(?:s?byte|u?short|u?int|u?long|float|double)";
const input = scalar + " v\\d+";
const argument = "(?:in )?v\\d+(?: != 0)?";
const stub = new RegExp([
    /^    \[global::System\.Runtime\.InteropServices\.UnmanagedCallersOnly\(EntryPoint = "(?:[^"\\\r\n]|\\["\\]|\\U[\da-fA-F]{8})+",\r?\n/.source,
    /        CallConvs = new\[\] \{ typeof\(global::System\.Runtime\.CompilerServices\.CallConvCdecl\) \}\)\]\r?\n/.source,
    "    public static (?:void|" + scalar + ") Symbol(\\d+)\\((?:" + input + "(?:, " + input + ")*)?\\)",
    " => F\\1\\((?:" + argument + "(?:, " + argument + ")*)?\\)(?: \\? \\(byte\\)1 : \\(byte\\)0)?;$"
].join(""), "gm");

export function inspectOutput(file, source) {
    const text = file === "generated/NativeSymbols.cs" ?
        source.replace(stub, "\n\n") : source;
    inspectManaged(file, text);
}
