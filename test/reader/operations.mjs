// Declare each observation once in the assertion client's type contract.
// The reader is ordinary Tsonic source, checked and emitted in a separate
// library build. A bad method, grant, result or import fails that build.
import { readFile } from "node:fs/promises";
import ts from "typescript";

export function operation(owner, member, tree) {
    const ctor = ts.isConstructorDeclaration(member);
    const factory = ctor || !!member.modifiers?.some(m => m.kind === ts.SyntaxKind.StaticKeyword);
    const name = ctor ? "create" : member.name.text;
    const args = member.parameters.map(p => ({
        id: p.name.text,
        type: p.type.getText(tree),
        optional: !!p.questionToken
    }));
    const result = ctor ? owner : member.type.getText(tree);
    return { owner, name, factory, ctor, args, result };
}

export async function operations() {
    const text = (await Promise.all(["client.d.mts", "checked.d.mts"].map(
        file => readFile(new URL(file, import.meta.url), "utf8")))).join("\n");
    const tree = ts.createSourceFile("client.d.mts",text,ts.ScriptTarget.Latest);
    const methods = [];
    const read = [];
    const classes = [];
    for (const node of tree.statements) {
        if (!ts.isClassDeclaration(node)) continue;
        const owner = node.name.text;
        classes.push(owner);
        for (const member of node.members) {
            if (member.modifiers?.some(m => m.kind === ts.SyntaxKind.PrivateKeyword)) continue;
            (owner === "Read" ? read : methods).push(operation(owner, member, tree));
        }
    }
    const readers = new Set(methods.flatMap(m => m.result.match(/Read<\w+>/g) ?? []));
    for (const owner of readers) {
        for (const m of read) methods.push({...m, owner, result:m.result.replace("Value",owner.slice(5,-1))});
    }
    const vocabulary = new Set([...text.matchAll(/= Vocabulary\.(\w+);/g)].map(row => row[1]));
    return { methods, classes, vocabulary };
}

export function body(method, vocabulary) {
    const {owner, name, args, result, ctor, factory} = method;
    function type(value) {
        return value.replace(/\b\w+\b/g, word => vocabulary.has(word) ? "string" : word);
    }
    const inputs = args.filter(p => p.id !== "this");
    const receiver = args.find(p => p.id === "this")?.type ?? owner;
    const params = inputs.map(p => p.id + ": " + type(p.type));
    if (!factory) params.unshift("view: " + receiver);
    const target = receiver.startsWith("owned<") ? "move(view)" : "view";
    const call = ctor ? "new " + owner : (factory ? owner : target) + "." + name;
    const actuals = inputs.map(p => p.type.startsWith("owned<") ? "move(" + p.id + ")" : p.id);
    if (ctor && owner === "ExternalParameter") actuals.splice(0, 2, "new ExternalWrites(normal, failure)");
    if (ctor && owner === "ExternalOperation") {
        actuals.splice(2, 4, "new ExternalBehavior(failure, affinity, reentrant, obligation)");
    }
    if (ctor && owner === "ProjectLimits") {
        actuals.splice(0, 7, "new SourceLimits(modules, bytes, nodes, diagnostics)", "new AnalysisLimits(depth, work, instances)");
    }
    const output = type(result).replace(", this>", ", view>");
    const statement = output === "void" ? "" : "return ";
    return "export function " + symbol(method) + "(" + params.join(", ") + "): " + output
        + " { " + statement + call + "(" + actuals.join(", ") + "); }";
}

export function symbol(method) {
    return "read" + method.owner.replace(/[<>]/g, "") + "_" + method.name;
}

export function source({ methods, classes, vocabulary }, specifier = "@tsonic/host") {
    const values = classes.filter(owner => methods.some(m => m.owner === owner && m.factory));
    const types = classes.filter(owner => !values.includes(owner));
    const lines = [
        'import { move, type uint32, type uint64, type int32, type borrow, type owned, type origins } from "tsonic/core";',
        'import { SourceLimits, AnalysisLimits, ExternalWrites, ExternalBehavior, ' + values.join(", ") + ' } from ' + JSON.stringify(specifier) + ';',
        'import type { ' + types.join(", ") + ', InputBytes, InputList, Expected, Actual } from ' + JSON.stringify(specifier) + ';'
    ];
    for (const method of methods) lines.push(body(method, vocabulary));
    return lines.join("\n") + "\n";
}
