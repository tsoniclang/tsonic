// Reference libraries submit their complete set of clients once. Build the reader in the frontend
// checkout, where its test modules and the bootstrap compiler have the same version.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { described } from "../../scripts/first-command.mjs";
import { accepted, collect } from "../../scripts/project.mjs";

export function collectUses(root, clients) {
    const cwd = process.env.TSONIC_ROOT ?? resolve(root, "../tsonic");
    // The timeout covers all clients. Checking 300 complete node: programs took 499.8 s under load.
    return JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), root], {
        cwd, input: JSON.stringify(clients), encoding: "utf8", timeout: 1_200_000, maxBuffer: 16 * 1024 * 1024,
    }));
}

// Only public visibility is read here. Overloads and calls are resolved by
// Tsonic in clientUses. Local symbol identity handles aliases and re-exports.
function hiddenInputs(folder, internal = []) {
    const paths = readdirSync(folder, { recursive: true })
        .filter(file => file.endsWith(".ts") && !internal.includes(file.slice(0, -3)))
        .map(file => join(folder, file));
    const project = ts.createProgram(paths, {
        target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler, noLib: true, types: [],
    });
    const checker = project.getTypeChecker();
    const resolve = symbol => symbol?.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    const available = new Set();
    const inputs = new Map();
    function types(node, into, reverse) {
        if (!node) return;
        // Callback inputs flow the other way. For example a library can
        // supply a value to an observer without returning it to its caller.
        if (ts.isFunctionTypeNode(node)) {
            for (const p of node.parameters) types(p.type, reverse, into);
            types(node.type, into, reverse);
            return;
        }
        if (ts.isTypeReferenceNode(node)) {
            const symbol = resolve(checker.getSymbolAtLocation(node.typeName));
            const nominal = ts.SymbolFlags.Class | ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias;
            if (symbol?.declarations?.length && (symbol.flags & nominal)) into.add(symbol);
        }
        ts.forEachChild(node, child => types(child, into, reverse));
    }
    function signature(decl) {
        if (decl.modifiers?.some(m => m.kind === ts.SyntaxKind.PrivateKeyword)) return;
        const needed = new Set();
        types(decl.type, available, needed);
        for (const p of decl.parameters ?? []) {
            if (p.name.getText() === "this") continue;
            types(p.type, needed, available);
        }
        if (needed.size) {
            const module = relative(folder, decl.getSourceFile().fileName);
            inputs.set(module + ":" + decl.getStart(), needed);
        }
    }
    for (const path of paths) {
        const module = checker.getSymbolAtLocation(project.getSourceFile(path));
        if (!module) continue;
        for (const exported of checker.getExportsOfModule(module)) {
            const symbol = resolve(exported);
            available.add(symbol);
            for (const decl of symbol.declarations ?? []) {
                if (ts.isClassDeclaration(decl) || ts.isInterfaceDeclaration(decl)) decl.members.forEach(signature);
                else signature(decl);
            }
        }
    }
    const hidden = new Set();
    for (const [key, needed] of inputs) {
        if ([...needed].some(type => !available.has(type))) hidden.add(key);
    }
    return hidden;
}

async function uses(root, clients) {
    const { compileClient } = await import(pathToFileURL(resolve("bootstrap/client.mjs")));
    const api = await compileClient("test/cases/uses.tsonic.ts", { roots: ["src/index.ts"] });
    const { name, internal } = JSON.parse(readFileSync(join(root, "tsonic.json"), "utf8"));
    const hidden = hiddenInputs(join(root, "src"), internal);
    const files = new Map();
    function source(instance, module) {
        if (instance !== name) return null;
        if (!files.has(module)) {
            const path = join(root, "src", module), bytes = readFileSync(path);
            const rules = path.replace(/\.ts$/, ".rules.json");
            const named = existsSync(rules) ? { text: bytes.toString(), rules: JSON.parse(readFileSync(rules, "utf8")) } : null;
            files.set(module, { instance, module, bytes, named });
        }
        return files.get(module);
    }
    function library(_, key) {
        if (key === name) return source(name, "index.ts");
        return name.endsWith(":") && key.startsWith(name) ? source(name, key.slice(name.length) + ".ts") : null;
    }
    const others = (project, rows) => described(api, project, rows);
    const found = new Map();
    for (const text of clients) {
        const main = { instance: "client", module: "main.ts", bytes: Buffer.from(text), named: null };
        const project = await collect(api, true, [main], { source, library, others });
        const program = accepted(api, project);
        for (const { indirect, ...use } of api.clientUses(program, main.instance)) {
            if (use.instance !== name) continue;
            if (indirect && !hidden.has(use.module + ":" + use.start)) continue;
            found.set(JSON.stringify(use), use);
        }
    }
    return [...found.values()];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const clients = JSON.parse(readFileSync(0, "utf8"));
    process.stdout.write(JSON.stringify(await uses(process.argv[2], clients)));
}
