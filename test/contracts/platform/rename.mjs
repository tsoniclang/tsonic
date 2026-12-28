import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../../..");
const compiler = process.env.TSONIC_ROOT ?? resolve(root, "../tsonic");
const api = await import(pathToFileURL(resolve(compiler, "dist/index.js")));
const json = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const { rename } = json("common/contracts/fs.json");

// Stand-ins for reader output. These are never supplied to a target build.
const io = { fails: true, reenters: false, thread: "any", requires: "nothing" };
const paths = "source: string, target: string";
const readers = {
    csharp: ["System.IO", [
        ["Directory", "Exists", "path: string", "boolean", { ...io, fails: false }],
        ["Directory", "Move", paths, "void", io],
        ["File", "Exists", "path: string", "boolean", { ...io, fails: false }],
        ["File", "Replace", paths + ", backup: string | null", "void", io],
        ["File", "Move", paths, "void", io]
    ]],
    rust: ["std::fs", [[null, "rename", paths, "void", io]]],
    mojo: ["host:fs", [[null, "rename", paths, "void", io]]]
};

function declare(project, module, methods) {
    api.mapModule(project, "provider", module, "fixture", "native");
    api.describeModule(project, "fixture", "native", module, "test");
    let last = null;
    for (const [owner, name, inputs, output, facts] of methods) {
        if (owner !== last) {
            api.declareType(project, owner, owner, owner, "export declare class " + owner + " implements ImplicitlyCopyable");
            api.stateFact(project, owner, "whole", 0, "category", "handle");
            last = owner;
        }
        const id = owner === null ? name : owner + "." + name;
        const signature = name + "(" + inputs + "): " + output + ";";
        if (owner === null) api.declareItem(project, id, name, name, "export declare function " + signature);
        else api.declareMember(project, id, name, "static " + signature);
        api.stateFact(project, id, "whole", 0, "fails", facts.fails ? "yes" : "no");
        api.stateFact(project, id, "whole", 0, "reenters", facts.reenters ? "yes" : "no");
        api.stateRequires(project, id, "whole", 0, facts.requires, null);
        api.stateThread(project, id, facts.thread, 0);
    }
}

export function supply(project, target, owner) {
    const directory = "platform-" + target;
    const manifest = json(directory + "/tsonic.json");
    assert.equal(manifest.name, "platform:");
    assert.deepEqual(manifest.targets, [target]);
    const pkg = json(directory + "/package.json");
    assert.equal(pkg.private, true);
    assert.equal(json("node-native/package.json").dependencies[pkg.name], pkg.version);
    const source = readFileSync(resolve(root, directory, "src/fs.ts"), "utf8");
    const { inputs, result, behavior, ...effects } = rename;
    assert(behavior.length);
    const parameters = inputs.map(({ name, type, mode, escapes }) => {
        assert.equal(mode, "read");
        assert.equal(escapes, false);
        return name + ": " + type;
    });
    const expected = "export function rename(" + parameters.join(", ") + "): " + result + " {";
    assert.deepEqual(source.split("\n").filter(line => line.startsWith("export function rename(")), [expected]);
    const [module, methods] = readers[target];
    const moves = methods.filter(([, name]) => name !== "Exists");
    for (const [, , args, output, facts] of moves) {
        assert.deepEqual(facts, effects);
        assert.equal(output, result);
        assert.equal(args.split(", ").slice(0, 2).join(", "), parameters.join(", "));
    }
    api.mapModule(project, owner, "platform:fs", "provider", "fs.ts");
    api.addModule(project, "provider", "fs.ts", Buffer.from(source));
    declare(project, module, methods);
}

function check(target) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 500000, 100000, 100);
    api.limitAnalysis(project, 512, 12000000, 100);
    api.limitEvaluation(project, 10000, 100, 1000000);
    api.addModule(project, "client", "use.ts", Buffer.from(
        'import { rename } from "platform:fs";\nexport function run(a: string, b: string): void { rename(a, b); }'
    ));
    api.addRoot(project, "client", "use.ts");
    api.addRoot(project, "provider", "fs.ts");
    supply(project, target, "client");
    const result = api.checkSource(project);
    assert(result.program, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics.slice(0, 3)));
    assert(api.programEntries(result.program).some(entry => entry.name === "rename"));
    console.log(target, "rename checked against reader fixtures");
}

if (import.meta.main) for (const target of Object.keys(readers)) check(target);
