import assert from "node:assert/strict";
import ts from "typescript";
import { names } from "./sources.mjs";

// Select original printer spans by syntax. Include the entire last line,
// retain indentation, and never print or transform a parsed declaration.
function lines(node) {
    const file = node.getSourceFile();
    const start = file.text.lastIndexOf("\n", node.getStart(file) - 1) + 1;
    const end = file.text.indexOf("\n", node.end);
    return file.text.slice(start, end === -1 ? undefined : end + 1);
}

function declarations(project) {
    const all = [];
    for (const file of project.files) {
        if (!file.path.endsWith(".mjs")) {
            continue;
        }
        const body = ts.createSourceFile(file.path, file.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
        for (const node of body.statements) {
            if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) {
                all.push(node);
            }
        }
    }
    return all;
}

export function readingSizes(number, project) {
    const rows = [];
    const all = declarations(project);
    const named = name => {
        const node = all.find(decl => decl.name?.text === name);
        assert.ok(node, "Missing emitted declaration " + name);
        return node;
    };
    const add = (name, nodes, span) => rows.push({ number, name, text: nodes.map(lines), span });
    const name = number === 4 ? "retire" : names[number];
    let root;
    if (number === 4) {
        const matches = all.filter(
            node =>
                ts.isFunctionDeclaration(node) &&
                /^retire(?:_\d+)?$/.test(node.name?.text) &&
                node.parameters.length === 3,
        );
        assert.equal(matches.length, 1, "Expected one retire(broker, error, ending)");
        root = matches[0];
    } else {
        root = named(name);
    }
    if (number === 11) {
        const pending = named("pending");
        const file = all.find(ts.isClassDeclaration);
        assert.ok(file, "Missing emitted File");
        const ctor = file.members.find(ts.isConstructorDeclaration);
        const method = file.members.find(member => member.name?.text === "close");
        const hook = method ?? named("close");
        const helpers = all.filter(node => /^release(?:_\d+)?$/.test(node.name?.text));
        const type = method ? [file] : [file, hook];
        add(name, [pending, ...type, root, ...helpers]);
        add("pending", [pending], "11 · pending");
        add("File", type, "11 · File including declarations");
        add("constructor", [ctor], "11 · File constructor");
        add("close", [hook], "11 · File.close");
        add("visit", [root], "11 · visit");
    } else if (number === 5) {
        let nested;
        function visit(node) {
            if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
                nested = node;
            } else {
                ts.forEachChild(node, visit);
            }
        }
        visit(root);
        const child = nested ?? named("add");
        add(name, nested ? [root] : [root, child]);
        add("add", [child], "5 · add");
    } else {
        add(name, [root]);
    }
    return rows;
}
