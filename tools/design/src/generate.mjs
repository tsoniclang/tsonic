import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import ts from "typescript";
import { children } from "./contract.mjs";
import * as prettier from "prettier";
import options from "../../../prettier.config.mjs";
import {
    attribute,
    checkDesignDirectory,
    exposed,
    fn,
    sourceFiles,
    sourceTree,
    target,
    tree,
    visible,
} from "./tree.mjs";

export const stub = 'export function design(): never { throw new Error("This is a design."); }';

// Follow calls made while evaluating constants, even through a renamed export.
function executions({ parsed, checker }) {
    const keep = new Set(),
        work = [];
    function add(node) {
        if (node && !keep.has(node)) {
            keep.add(node);
            work.push(node);
        }
    }
    function visit(node) {
        if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
            const expression = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
            for (const d of target(checker, expression)?.declarations ?? []) {
                if (ts.isClassDeclaration(d)) {
                    for (const member of children(d)) {
                        if (ts.isConstructorDeclaration(member) || ts.isPropertyDeclaration(member)) {
                            add(member);
                        }
                    }
                } else if (fn(d)) {
                    add(d);
                }
            }
        }
        ts.forEachChild(node, visit);
    }
    // The presence of borrowed storage is observable through origins<T, ...>.
    function storage(node) {
        if (ts.isTypeReferenceNode(node) && node.typeName.getText() === "origins") {
            const result = node.typeArguments?.[0];
            if (result && ts.isTypeReferenceNode(result)) {
                for (const def of target(checker, result.typeName)?.declarations ?? []) {
                    if (ts.isClassDeclaration(def)) {
                        for (const member of children(def)) {
                            if (
                                ts.isPropertyDeclaration(member) &&
                                member.type &&
                                /\b(?:borrow|mut)\s*</.test(member.type.getText())
                            ) {
                                keep.add(member);
                            }
                        }
                    }
                }
            }
        }
        ts.forEachChild(node, storage);
    }
    for (const file of parsed.values()) {
        storage(file);
        for (const s of children(file)) {
            if (ts.isVariableStatement(s)) {
                visit(s);
            }
        }
    }
    while (work.length) {
        visit(work.pop());
    }
    return keep;
}

function surface(file, kept) {
    const used = new Set(),
        declarations = new Map(),
        waiting = [];
    let needsStub = false;
    function note(node) {
        if (ts.isIdentifier(node)) {
            used.add(node.text);
        }
        ts.forEachChild(node, note);
    }
    function member(node) {
        if (!fn(node) || !node.body || kept.has(node)) {
            note(node);
            return node;
        }
        ts.forEachChild(node, c => {
            if (c !== node.body) {
                note(c);
            }
        });
        needsStub = true;
        const block = ts.factory.createBlock([
            ts.factory.createExpressionStatement(
                ts.factory.createCallExpression(ts.factory.createIdentifier("design"), undefined, []),
            ),
        ]);
        return ts.visitEachChild(node, c => (c === node.body ? block : c), ts.nullTransformationContext);
    }
    const attrs = new Map();
    let pending = [];
    function include(node) {
        for (const a of attrs.get(node) ?? []) {
            note(a);
            declarations.set(a, a);
        }
        if (ts.isClassDeclaration(node)) {
            ts.forEachChild(node, c => {
                if (!node.members.includes(c)) {
                    note(c);
                }
            });
            const members = children(node)
                .filter(m => visible(m) || kept.has(m))
                .map(member);
            declarations.set(
                node,
                ts.factory.updateClassDeclaration(
                    node,
                    node.modifiers,
                    node.name,
                    node.typeParameters,
                    node.heritageClauses,
                    members,
                ),
            );
        } else {
            declarations.set(node, member(node));
        }
    }
    for (const node of children(file)) {
        if (ts.isImportDeclaration(node)) {
            continue;
        }
        if (attribute(node)) {
            pending.push(node);
            continue;
        }
        attrs.set(node, pending);
        pending = [];
        if (exposed(node)) {
            include(node);
        } else {
            waiting.push(node);
        }
    }
    for (let i = 0; i < waiting.length; i++) {
        const n = waiting[i];
        const needed = ts.isVariableStatement(n)
            ? n.declarationList.declarations.some(d => used.has(d.name.getText()))
            : n.name && used.has(n.name.getText());
        if (needed && !declarations.has(n)) {
            include(n);
            i = -1;
        }
    }
    return render({ file, declarations, needsStub, used });
}

function separated(node, file) {
    return /\n[ \t]*\r?\n/.test(file.text.slice(node.pos, node.getStart(file)));
}

function render({ file, declarations, needsStub, used }) {
    const printer = ts.createPrinter({ removeComments: true });
    const print = n => printer.printNode(ts.EmitHint.Unspecified, n, file);
    function declaration(node) {
        if (!ts.isClassDeclaration(node) || !node.members.length) {
            return print(node);
        }
        const head = ts.factory.updateClassDeclaration(
            node,
            node.modifiers,
            node.name,
            node.typeParameters,
            node.heritageClauses,
            [],
        );
        const parts = [print(head).replace(/\{\s*\}$/, "{")];
        for (const member of node.members) {
            if (parts.length > 1 && separated(member, file)) {
                parts.push("");
            }
            parts.push(print(member));
        }
        return [...parts, "}"].join("\n");
    }
    let imports = true;
    const lines = [];
    if (needsStub) {
        const prefix = posix.relative(posix.dirname(file.fileName), ".") || ".";
        lines.push(`import { design } from "${prefix}/design.js";`);
    }
    for (const n of children(file)) {
        let node = declarations.get(n);
        if (ts.isImportDeclaration(n)) {
            const clause = n.importClause,
                bindings = clause?.namedBindings;
            node = n;
            if (bindings && ts.isNamedImports(bindings)) {
                const keep = bindings.elements.filter(e => used.has(e.name.text));
                if (!keep.length && !clause.name) {
                    continue;
                }
                const imports = ts.factory.updateImportClause(
                    clause,
                    clause.isTypeOnly,
                    clause.name,
                    keep.length ? ts.factory.updateNamedImports(bindings, keep) : undefined,
                );
                node = ts.factory.updateImportDeclaration(n, n.modifiers, imports, n.moduleSpecifier, n.attributes);
            }
        }
        if (node) {
            const first = imports && !ts.isImportDeclaration(n);
            if (lines.length && (first || separated(n, file))) {
                lines.push("");
            }
            imports = imports && ts.isImportDeclaration(n);
            lines.push(declaration(node));
        }
    }
    return lines.join("\n");
}

// Keep the in-memory dependency surface and generated files on the same
// declaration walk. Existing on-disk designs are never filled in by this path.
function* declarations(source) {
    const model = tree(source);
    if (model.parsed.has("design.ts")) {
        throw Error("design.ts is reserved for the design stub");
    }
    const kept = executions(model);
    yield ["design.ts", () => stub];
    for (const [name, file] of model.parsed) {
        yield [name, () => surface(file, kept)];
    }
}

export function interfaceFiles(source) {
    const result = new Map();
    for (const [name, render] of declarations(source)) {
        result.set(name, render());
    }
    return result;
}

export async function generate(source, design) {
    checkDesignDirectory(design);
    const created = [];
    for (const [name, read] of declarations(sourceFiles(sourceTree(source)))) {
        const path = join(design, name);
        if (existsSync(path)) {
            continue;
        }
        const text = await prettier.format(read(), { ...options, filepath: name });
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text, { flag: "wx" });
        created.push(name);
    }
    return created;
}
