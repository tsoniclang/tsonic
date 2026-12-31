// LLD 8, Managed output checks. A provider cannot relax these checks.
import { rawTemplate, rawUnit } from "./raw.mjs";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const restricted = [
    "ImmutableCollectionsMarshal",
    "Unsafe",
    "MemoryMarshal",
    "CollectionsMarshal",
    "Marshal",
    "GCHandle",
    "NativeMemory",
    "NativeLibrary",
    "DllImport",
    "LibraryImport",
    "UnmanagedCallersOnly",
    "UnscopedRef",
];
const handles = ["DangerousAddRef", "DangerousGetHandle", "DangerousRelease"];
const matchNames = terms => new RegExp("\\b(?:" + terms.join("|") + ")(?:Attribute)?\\b", "u");
const names = matchNames([...restricted, ...handles]);
const otherNames = matchNames(restricted);
const handleNames = matchNames(handles);
const raw =
    /(?<!@)\bunsafe\b|(?<!@)\bfixed\s*\(|\bdelegate\s*\*|\b(?:AsPointer|PointerToString|WithAllowUnsafe)\s*\(|<AllowUnsafeBlocks>\s*[Tt][Rr][Uu][Ee]/u;
const escape = /\\(?:u([\da-f]{4})|U([\da-f]{8}))/gi;

function decode(text) {
    return text.replace(escape, (_, a, b) => String.fromCodePoint(parseInt(a || b, 16)));
}

// Templates contain C# inside quoted strings. Inspect their literal text too.
// Restrict each checked ABI declaration to its own emission site.
const search =
    "    [global::System.Runtime.InteropServices.DefaultDllImportSearchPaths(global::System.Runtime.InteropServices.DllImportSearchPath.AssemblyDirectory)]";
const attribute =
    '`    [global::System.Runtime.InteropServices.DllImport("${row.image}", EntryPoint = "${row.name}", ExactSpelling = true, CallingConvention = global::System.Runtime.InteropServices.CallingConvention.Winapi)]`,';
const declaration =
    'lines.push(`    private static extern ${typeName(row.result.type)} Foreign${row.id}(${parameters.join(", ")});`);';

function template(path, rows, source = readFileSync(path, "utf8")) {
    if (
        path === "command/raw.ts" ||
        path === "src/printer/machine/pointer.ts" ||
        path === "reader/inspection/Fields.cs"
    ) {
        if (!rawTemplate(path, source)) {
            rows.push(path + " altered raw projection");
        }
        return;
    }
    const lines = source.split(/\r?\n/);
    for (const [i, line] of lines.entries()) {
        const body = line.trim();
        if (
            path === "src/printer/symbol.ts" &&
            body ===
                "lines.push(`    [global::System.Runtime.InteropServices.UnmanagedCallersOnly(EntryPoint = ${quoted(name)},`);" &&
            lines[i + 1]?.trim() ===
                'lines.push("        CallConvs = new[] { typeof(global::System.Runtime.CompilerServices.CallConvCdecl) })]");'
        ) {
            continue;
        }
        if (
            path === "src/printer/foreign.ts" &&
            body === attribute &&
            lines[i - 4]?.trim() === "lines.push(" &&
            lines[i - 3]?.trim() === '"' + search + '",' &&
            lines[i - 2]?.trim() === ");" &&
            lines[i - 1]?.trim() === "lines.push(" &&
            lines[i + 1]?.trim() === ");" &&
            lines[i + 2]?.trim() === declaration
        ) {
            continue;
        }
        if (!body || body.startsWith("//")) {
            continue;
        }
        const text = decode(body);
        if (names.test(text) || raw.test(text)) {
            rows.push(path + "\t" + body);
        }
    }
}

export function remaining() {
    const rows = [];
    for (const parent of ["src/printer", "runtime", "src/project"]) {
        for (const file of readdirSync(parent, { recursive: true })) {
            if (/\.(?:cs|ts)$/.test(file)) {
                template(join(parent, file).replaceAll("\\", "/"), rows);
            }
        }
    }
    for (const parent of ["command", "reader", "build", "test/support"]) {
        for (const file of readdirSync(parent, { recursive: true })) {
            if (/\.(?:cs|mjs|csproj|props|targets)$/.test(file)) {
                template(join(parent, file).replaceAll("\\", "/"), rows);
            }
        }
    }
    template("command/setup.ts", rows);
    template("command/raw.ts", rows);
    return rows.sort();
}

// The emitter writes escaped C# literals. A user string, including the
// text of an import or of this compiler itself, is data. Keep the code of
// interpolations visible. Unrecognised literal forms fail closed.
const token = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
function tokens(source) {
    return source.replace(token, (literal, at) => {
        if (source[at - 1] === "$" || source.slice(at - 2, at) === "@$") {
            return literal;
        }
        return literal.replace(/[^\n]/g, " ");
    });
}

export function inspectManaged(file, source) {
    const text = decode(tokens(source));
    const hit = names.exec(text) || raw.exec(text);
    if (!hit) {
        return;
    }
    const line = text.slice(0, hit.index).split("\n").length;
    throw new Error(file + ":" + line + " forbidden in managed C# " + hit[0]);
}

// Only the separate C entry file can contain the approved attribute.
// Match its entire three-line bridge including the ABI and forwarding call.
const scalar = "(?:s?byte|u?short|u?int|u?long|float|double)";
const identifier = "@?[\\p{L}\\p{Nl}_][\\p{L}\\p{Nl}\\p{Nd}\\p{Pc}\\p{Mn}\\p{Mc}\\p{Cf}]*";
const input = scalar + " " + identifier;
const argument = "(?:in )?" + identifier + "(?: != 0)?";
const stub = new RegExp(
    [
        /^    \[global::System\.Runtime\.InteropServices\.UnmanagedCallersOnly\(EntryPoint = "([_a-zA-Z][_a-zA-Z0-9]*)",\r?\n/
            .source,
        /        CallConvs = new\[\] \{ typeof\(global::System\.Runtime\.CompilerServices\.CallConvCdecl\) \}\)\]\r?\n/
            .source,
        "    public static (void|" + scalar + ") Symbol\\d+\\(((?:" + input + "(?:, " + input + ")*)?)\\)",
        " => (" +
            identifier +
            ")\\.(" +
            identifier +
            ")\\(((?:" +
            argument +
            "(?:, " +
            argument +
            ")*)?)\\)( \\? \\(byte\\)1 : \\(byte\\)0)?;$",
    ].join(""),
    "gmu",
);

// Require the fixture to name the selected entry and its exact managed destination.
// Strip only the two attribute lines. All remaining text still passes inspectManaged.
function checkedSymbol(file, source, expected) {
    const matches = [...source.matchAll(stub)];
    if (!expected || matches.length !== 1) {
        throw new Error(file + " forbidden C entry");
    }
    const [text, entry, result, inputs, owner, target, values, convert] = matches[0];
    const params = inputs ? inputs.split(", ") : [];
    const args = values ? values.split(", ") : [];
    if (
        entry !== expected.entry ||
        owner !== expected.owner ||
        target !== expected.method ||
        args.length !== params.length ||
        (convert && result !== "byte")
    ) {
        throw new Error(file + " forbidden C entry or destination");
    }
    for (const [i, param] of params.entries()) {
        const [type, name] = param.split(" ");
        if (args[i] !== name && args[i] !== "in " + name && !(type === "byte" && args[i] === name + " != 0")) {
            throw new Error(file + " forbidden C argument");
        }
    }
    return source.replace(text, "\n\n" + text.split("\n")[2]);
}

const image =
    /^    \[global::System\.Runtime\.InteropServices\.DllImport\("libts_[a-f0-9]{64}\.(?:so|dylib)", EntryPoint = "[_a-zA-Z][_a-zA-Z0-9]*", ExactSpelling = true, CallingConvention = global::System\.Runtime\.InteropServices\.CallingConvention\.Winapi\)\]$/;
const method = new RegExp("^    private static extern (?:void|" + scalar + ") Foreign[0-9]+\\((.*)\\);$");
const parameter = new RegExp("^(?:" + scalar + "|(?:in|ref) byte) a([0-9]+)$");

function checkedImports(source) {
    const lines = source.split(/\r?\n/);
    if (
        lines[0] === "// <auto-generated/>" &&
        lines[1] === "#nullable enable annotations" &&
        lines[2] === "#nullable disable warnings"
    ) {
        lines.splice(0, 3);
    }
    if (
        lines[0] !== "namespace Tsonic.Generated;" ||
        lines[1] !== "internal static partial class CompilerServices" ||
        lines[2] !== "{" ||
        lines.at(-2) !== "}" ||
        lines.at(-1) !== "" ||
        lines.length < 8 ||
        (lines.length - 5) % 3 !== 0
    ) {
        return false;
    }
    for (let i = 3; i < lines.length - 2; i += 3) {
        if (lines[i] !== search || !image.test(lines[i + 1])) {
            return false;
        }
        const entry = method.exec(lines[i + 2]);
        if (!entry) {
            return false;
        }
        if (entry[1] && entry[1].split(", ").some((arg, n) => parameter.exec(arg)?.[1] !== String(n))) {
            return false;
        }
    }
    return true;
}

export function inspectOutput(file, source, expected) {
    if (file === "generated/RawStorage.cs") {
        if (rawUnit(source)) {
            return;
        }
        throw new Error(file + " forbidden raw projection");
    }
    if (file === "generated/ForeignCalls.cs") {
        if (checkedImports(source)) {
            return;
        }
        throw new Error(file + " forbidden managed import declaration");
    }
    const text = file === "generated/NativeSymbols.cs" ? checkedSymbol(file, source, expected) : source;
    inspectManaged(file, text);
}

const exceptions = "/shared/tsonic-reports/12-lowering/unsafe-exceptions.md";

// The signed file describes the scope of the decision. It cannot
// supply exceptions to template(), inspectManaged() or inspectOutput().
export const decisions = Object.freeze([
    "| C# | host:fs.create_dir | exclusive creation of one directory for makeFolder and makeTemporary (files decision below) |",
    "| C# | host:fs.makeHardLink | two borrowed paths, standard hard link (files decision below) |",
    "| C# | host:fs.removeFile | unlink final entry, report absence (files decision below) |",
    "| C# | no unsafe block | only generated private imports for the file rows above, with checked scalar and borrowed range arguments |",
    "| C# | §5 lines 132–133, generated reader | Only pinning the proven spans for the duration of the matching generated import and that invocation where required. |",
]);

export function verifyDecisions(source = existsSync(exceptions) ? readFileSync(exceptions, "utf8") : null) {
    if (source === null) {
        return;
    }
    const rows = source
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => /^\|\s*C#\s*\|/.test(line));
    if (rows.length !== decisions.length || rows.sort().some((line, i) => line !== decisions[i])) {
        throw new Error("Update the C# site proofs to match the signed exceptions before use");
    }
}

function sources(root, prefix, output, onlyHandles) {
    for (const item of readdirSync(root, { withFileTypes: true })) {
        const name = item.name;
        const path = join(root, name);
        const key = prefix + "/" + name;
        if (item.isDirectory()) {
            if (![".git", ".analysis", ".temp", "node_modules", "bin", "obj", "out", "dist"].includes(name)) {
                sources(path, key, output, onlyHandles);
            }
            continue;
        }
        if (!/\.(?:csx?|csproj|props|targets|mjs)$/.test(name)) {
            continue;
        }
        if (key.startsWith("backend/test/architecture/") || key.startsWith("backend/test/support/")) {
            continue;
        }
        const source = readFileSync(path, "utf8");
        const lines = source.split(/\r?\n/);
        const code = /\.csx?$/.test(name) ? tokens(source).split(/\r?\n/) : lines;
        const hits = [];
        for (let i = 0; i < code.length; ++i) {
            const text = code[i].trim();
            if (!text || text.startsWith("//")) {
                continue;
            }
            if (name.endsWith(".mjs") && testInput(key, text)) {
                continue;
            }
            const site = decode(text);
            if (onlyHandles ? handleNames.test(site) : raw.test(site) || otherNames.test(site)) {
                hits.push(lines[i].trim());
            }
        }
        if (hits.length) {
            output.set(key, hits.sort());
        }
    }
}

function testInput(key, text) {
    // These are source language operations, assertions and deliberately
    // rejected provider declarations from the metadata reader's input.
    if (key === "libs/modules/js/js/src/fetch/transport.mjs" && text === '"unsafe-url",') {
        return true;
    }
    if (
        key === "libs/modules/js/js/test/native/fetch/transport.mjs" &&
        text === 'const hidden = await run(base + "/hide", { referrer: base + "/a", referrerPolicy: "unsafe-url" });'
    ) {
        return true;
    }
    if (!key.startsWith("backend/test/")) {
        return false;
    }
    if (/^assert\.(?:match|doesNotMatch|throws)\(/.test(text)) {
        return true;
    }
    if (/\bunsafe\(\(\) =>/.test(text) && !names.test(text)) {
        return true;
    }
    if (/^(?:(?:const client = |const cwd = program\()?`)?import \{ [uU]nsafe \} from "lang:unsafe";$/.test(text)) {
        return true;
    }
    if (
        key === "backend/test/programs/workers.test.mjs" &&
        text === "export declare class Thread<T extends Send> implements Unsafe<Send> {"
    ) {
        return true;
    }
    if (key === "backend/test/command/source-import.test.mjs") {
        return [
            "public static unsafe int Next(int n) { int* p = &n; return *p + 1; }",
            `writeFileSync(ordinary, 'public class Plain { public const string Text = "unsafe"; }');`,
        ].includes(text);
    }
    if (key !== "backend/test/reader/libraries.test.mjs") {
        return false;
    }
    return [
        "<TargetFramework>net11.0</TargetFramework><AllowUnsafeBlocks>true</AllowUnsafeBlocks>",
        "public unsafe static int Flag;",
        "public unsafe static int Fetch() => 2;",
        "public unsafe bool MoveNext() => false;",
        'for (const item of rows.items) if (item.name === "GetEnumerator") throw new Error("Implicit unsafe step");',
    ].includes(text);
}

export function pending(onlyHandles = false) {
    const rows = new Map();
    sources("test", "backend/test", rows, onlyHandles);
    const root = process.env.TSONIC_WORKSPACE ?? resolve("../..");
    sources(process.env.TSONIC_LIBRARIES ?? join(root, "libs"), "libs", rows, onlyHandles);
    for (const [name, env] of [
        ["globals-native", "TSONIC_GLOBALS_NATIVE"],
        ["node-native", "TSONIC_NODE_NATIVE"],
    ]) {
        if (process.env[env]) {
            sources(process.env[env], name, rows, onlyHandles);
        }
    }
    return Object.fromEntries([...rows].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
}

export function shrink(old, current) {
    for (const [file, lines] of Object.entries(current)) {
        const prior = [...(old[file] ?? [])];
        for (const line of lines) {
            const i = prior.indexOf(line);
            if (i < 0) {
                throw new Error(file + " has an unapproved site " + line);
            }
            prior.splice(i, 1);
        }
    }
    return (
        "{\n" +
        Object.entries(current)
            .map(([key, lines]) => "  " + JSON.stringify(key) + ": " + JSON.stringify(lines))
            .join(",\n") +
        "\n}\n"
    );
}
