import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Use the same parser as the shared architecture tests.
const ts = createRequire(import.meta.resolve("@tsonic/host/build"))("typescript");

// Part 3 §5. A dynamic reference flag must be legal for both outcomes.
const loan = ["operations/argument", "operations/call", "operations/transfer"];
const raw = [...loan, "operations/list", "releases/ending", "values/place", "values/view"];
const reference = [
    ...loan,
    "adapters/conversion",
    "control/control",
    "operations/compute",
    "operations/machine",
    "operations/machine-input",
    "operations/prefix",
    "types/struct",
];
const owners = new Map([
    ["Load", ["tree/tree", "values/place", "values/view", "values/arm", "operations/list", "operations/compute"]],
    ["Element", ["values/place"]],
    ["Lent", ["values/place"]],
    ["Common", ["values/arm"]],
    ["Payload", ["values/arm"]],
    ["Remap", ["values/union"]],
    ["Captured", ["operations/closure"]],
    ["Defer", ["releases/step", "types/environment"]],
    ["VerifiedAccess", ["tree/tree", "operations/list", "values/union"]],
    ["Cast", ["values/number", "adapters/conversion"]],
    ["Convention", ["routine", "adapters/foreign"]],
]);

function numeric(type) {
    if (!type) {
        return false;
    }
    if (ts.isConditionalExpression(type)) {
        return numeric(type.whenTrue) && numeric(type.whenFalse);
    }
    if (ts.isStringLiteralLike(type)) {
        return /^(?:[iu](?:8|16|32|64|size)|f(?:32|64))$/.test(type.text);
    }
    if (ts.isPropertyAccessExpression(type)) {
        return type.name.text === "name" && ts.isIdentifier(type.expression) && type.expression.text === "to";
    }
    if (!ts.isCallExpression(type) || !ts.isIdentifier(type.expression) || type.expression.text !== "concat") {
        return false;
    }
    const [prefix, width] = type.arguments;
    return (
        type.arguments.length === 2 &&
        ts.isStringLiteralLike(prefix) &&
        /^[iu]$/.test(prefix.text) &&
        ts.isIdentifier(width) &&
        width.text === "width"
    );
}

function construction(allow, name, args) {
    const files = owners.get(name);
    if (files) {
        allow(name, files);
    }
    if (name === "Address") {
        if (args[2]?.kind !== ts.SyntaxKind.TrueKeyword) {
            allow("raw Address", raw);
        }
        if (args[2]?.kind !== ts.SyntaxKind.FalseKeyword) {
            allow("reference Address", reference);
        }
    }
    if (name === "Cast") {
        assert.ok(numeric(args[1]), "Cast requires a numeric destination");
    }
}

function names(tree) {
    const result = new Map();
    for (const entry of tree.statements) {
        if (!ts.isImportDeclaration(entry)) {
            continue;
        }
        const bindings = entry.importClause?.namedBindings;
        if (!bindings || !ts.isNamedImports(bindings)) {
            continue;
        }
        for (const name of bindings.elements) {
            result.set(name.name.text, (name.propertyName ?? name.name).text);
        }
    }
    return result;
}

// Part 6B. Only the explicit allocation, deallocation and pointer conversions.
const runtimeCasts = new Set([
    ".as_ptr().cast(), layout) } } }",
    "core::ptr::NonNull::new(unsafe { std::alloc::alloc(layout) }.cast())",
    ").cast()",
    ".cast::<",
    ".as_ptr().cast()",
    ".as_mut_ptr().cast()",
    ".as_ptr().cast_const().cast()",
    ".cast()",
    ".cast())",
    ".cast_mut().cast())",
    ".map_or(core::ptr::null_mut(), |p| p.as_ptr().cast())",
    ".map_or(core::ptr::null(), |p| p.as_ptr().cast_const().cast())",
]);

function inspect(tree) {
    const imports = names(tree);
    const file = tree.fileName.replace(/\.ts$/, "");
    function allow(subject, paths) {
        assert.ok(
            paths.some(
                path => file === (path.startsWith("tree/") || path.startsWith("printer/") ? path : "emit/" + path),
            ),
            tree.fileName + " cannot create " + subject,
        );
    }
    function visit(node) {
        if (ts.isNewExpression(node)) {
            const ref = node.expression;
            const name = ts.isIdentifier(ref)
                ? (imports.get(ref.text) ?? ref.text)
                : ts.isPropertyAccessExpression(ref)
                  ? ref.name.text
                  : null;
            construction(allow, name, node.arguments ?? []);
        }
        if (ts.isPropertyAccessExpression(node)) {
            if (node.name.text === "markReference") {
                allow("markReference", ["tree/tree", "routine"]);
            }
            if (node.name.text === "bindElement") {
                allow("bindElement", ["body"]);
            }
        }
        if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
            if (/^cast(?:_mut|_const)?$/.test(node.text)) {
                allow("pointer method", ["values/union"]);
            }
            if (/&raw\b|\.cast(?:_mut|_const)?\b|\bas\s+\*(?:mut|const)\b/.test(node.text)) {
                if (
                    node.text === "pointer.cast" &&
                    (file === "emit/adapters/runtime" || file === "printer/runtime") &&
                    ts.isBinaryExpression(node.parent) &&
                    [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(
                        node.parent.operatorToken.kind,
                    )
                ) {
                    return;
                }
                if (file === "printer/runtime" && runtimeCasts.has(node.text)) {
                    return;
                }
                if (file === "printer/driver" && node.text === "(&*at.cast::<") {
                    return;
                }
                allow("pointer spelling", [
                    "printer/code",
                    "printer/names",
                    "printer/statement",
                    "printer/release/step",
                    "printer/parts",
                ]);
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
}

export function checkAccess(files, choices) {
    const declarations = new Map();
    for (const [file, text] of files) {
        const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
        for (const row of tree.statements) {
            if (ts.isClassDeclaration(row) && row.name && choices.get(row.name.text) === file) {
                declarations.set(row.name.text, file);
            }
        }
        inspect(tree);
    }
    for (const [name, file] of choices) {
        assert.equal(declarations.get(name), file, file + " must declare " + name);
    }
}
