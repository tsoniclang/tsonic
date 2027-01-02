// Shared design, bodies §§2 and 7. Check the declaration behind a name,
// including aliases and imports resolved through the local source tree.
import { relative, sep } from "node:path";
import ts from "typescript";
import { loadReaders, moduleName, namesOf, owners, sharedPath, specifierOf } from "./target-reads.mjs";

const hidden = new Set([
    "core/bodies/accesses",
    "core/bodies/body",
    "core/bodies/builder",
    "core/bodies/consumers",
    "core/bodies/edge",
    "core/bodies/element-uses",
    "core/bodies/fillers",
    "core/bodies/inputs",
    "core/bodies/links",
    "core/bodies/operands",
    "core/bodies/release",
    "core/bodies/uses",
    "core/bodies/verified",
    "core/bodies/walk",
    "core/bodies/ways",
    "core/storage/marks",
    "core/storage/place",
    "core/storage/slot",
    "program/rows/operands",
    "program/rows/outline",
    "program/rows/function-source",
    "program/search/function-sources",
    "program/rows/order",
]);
const privateNames = new Set(["OperationId", "SlotId", "BlockId", "Verified", "BodyRows", "VerifiedPool", "SlotSpace"]);
const queries = new Map([
    ["program/targets/publication/select.Selection", ["body"]],
    ["program/targets/control/bodies.SelectedBody", ["statement", "expression", "binding", "cleanup"]],
]);
export const bodyReads = [...queries.values()].flat();

function privateModule(path) {
    return (
        hidden.has(path) ||
        path === "program/reads" ||
        path.startsWith("program/reads/") ||
        (path.startsWith("core/operations/") && path !== "core/operations/machine")
    );
}

export function proofGrants(grants) {
    const errors = [];
    for (const [path, names] of grants) {
        if (privateModule(path)) {
            errors.push(path);
        } else {
            for (const name of names) {
                if (privateNames.has(name)) {
                    errors.push(path + "." + name);
                }
            }
        }
    }
    return errors;
}

function exposed(checker, symbol) {
    if (!symbol) {
        return;
    }
    const origin = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    for (const declaration of origin.declarations ?? []) {
        const path = sharedPath(declaration.getSourceFile().fileName);
        if (!path) {
            continue;
        }
        if (privateModule(path) || privateNames.has(origin.name)) {
            return path + "." + origin.name;
        }
        if (ts.isTypeAliasDeclaration(declaration) && ts.isTypeReferenceNode(declaration.type)) {
            const ref = checker.getSymbolAtLocation(declaration.type.typeName);
            const target = ref && ref.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(ref) : ref;
            if (target && privateNames.has(target.name)) {
                return path + "." + origin.name + " exposes " + target.name;
            }
        }
    }
}

function dependency(node, specifier, checker, fail) {
    if (!ts.isStringLiteralLike(specifier)) {
        return fail(node, "nonliteral dependency");
    }
    const path = moduleName(checker, specifier);
    if (path === undefined) {
        return;
    }
    if (privateModule(path)) {
        return fail(node, "private body reader @" + path);
    }
    const names = namesOf(node);
    if (!names.length && /^(core|program)\//.test(path)) {
        return fail(node, "named imports required for @" + path);
    }
    for (const name of names) {
        if (privateNames.has(name)) {
            fail(node, "proof input @" + path + "." + name);
        }
    }
}

// The printer owns enumeration of the output. During construction an emitter
// can append, finish a reservation, ask for the size or inspect a known child.
// Do not leak a whole collection to an untyped helper or a second walk.
const collections = new Set([
    "items",
    "methods",
    "expressions",
    "statements",
    "blocks",
    "constants",
    "policies",
    "environments",
    "unwind",
    "dispatches",
]);
const buildMethods = new Set(["add", "push", "run", "reserve", "complete"]);
const lookups = new Set(["at", "item", "count", "len"]);
const edits = new Set([...buildMethods, "replace", "splice", "pop", "sort", "reverse", "remove", "clear"]);

// Integer ids are also valid individual child references. Distinguish them
// from an induction variable used to enumerate all rows of an output array.
function indexedWalk(checker, access) {
    const index = access.argumentExpression;
    if (!ts.isIdentifier(index)) {
        return false;
    }
    const id = checker.getSymbolAtLocation(index);
    for (let p = access.parent; p && !ts.isFunctionLike(p); p = p.parent) {
        if (ts.isForStatement(p) && p.initializer && ts.isVariableDeclarationList(p.initializer)) {
            if (p.initializer.declarations.some(d => id && id === checker.getSymbolAtLocation(d.name))) {
                return true;
            }
        }
    }
    return false;
}

function assigned(node) {
    const p = node.parent;
    return ts.isBinaryExpression(p) && p.left === node && p.operatorToken.kind === ts.SyntaxKind.EqualsToken;
}

function inPrinter(node) {
    return /\/compilers\/[^/]+\/src\/printer\//.test(node.getSourceFile().fileName.split(sep).join("/"));
}

function nativeTree(type) {
    const symbol = type.getSymbol();
    return (
        (symbol?.name === "Tree" || symbol?.name === "Routine") &&
        symbol.declarations?.some(d =>
            /\/compilers\/[^/]+\/src\/tree\//.test(d.getSourceFile().fileName.split(sep).join("/")),
        )
    );
}

function fromPrinter(checker, node, seen = new Set()) {
    if (ts.isCallExpression(node)) {
        const declaration = checker.getResolvedSignature(node)?.getDeclaration();
        return declaration && inPrinter(declaration);
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        return fromPrinter(checker, node.expression, seen);
    }
    if (!ts.isIdentifier(node)) {
        return false;
    }
    const origin = checker.getSymbolAtLocation(node)?.valueDeclaration;
    if (!origin || seen.has(origin) || !ts.isVariableDeclaration(origin) || !origin.initializer) {
        return false;
    }
    seen.add(origin);
    return fromPrinter(checker, origin.initializer, seen);
}

// The tree takes complete rows in a method of its own, as it does in its constructor: this.methods = move(rows).
function takesRows(checker, node) {
    const method = ts.findAncestor(node, ts.isFunctionLike);
    if (node.expression?.kind !== ts.SyntaxKind.ThisKeyword || !method || !ts.isMethodDeclaration(method)) {
        return false;
    }
    const owner = method.parent;
    if (!ts.isClassDeclaration(owner) || !nativeTree(checker.getTypeAtLocation(owner))) {
        return false;
    }
    const value = node.parent.right;
    return (
        ts.isCallExpression(value) &&
        value.expression.getText() === "move" &&
        value.arguments.length === 1 &&
        ts.isIdentifier(value.arguments[0])
    );
}

function outputAccess(checker, node, expr, key, fail) {
    if ((key === "replace" || key === "replaceAll") && fromPrinter(checker, expr)) {
        fail(node, "replacement in printed output");
    }
    if (key && !collections.has(key)) {
        return;
    }
    const type = checker.getNonNullableType(checker.getTypeAtLocation(expr));
    const types = type.isUnionOrIntersection() ? type.types : [type];
    if (!types.some(nativeTree)) {
        return;
    }
    const parent = node.parent;
    const method = ts.isPropertyAccessExpression(parent) && parent.expression === node ? parent.name.text : null;
    const indexed = ts.isElementAccessExpression(parent) && parent.expression === node;
    if (inPrinter(node)) {
        if (assigned(node) || (indexed && assigned(parent)) || edits.has(method)) {
            fail(node, "printer mutates output tree " + key);
        }
        return;
    }
    if (key && !ts.isBindingElement(node)) {
        if (method && ts.isCallExpression(parent.parent) && parent.parent.expression === parent) {
            if (buildMethods.has(method) || lookups.has(method)) {
                return;
            }
            // The same field name can hold an index of numeric ids instead
            // of output rows. Resolve the index declaration before allowing it.
            if (
                (method === "lookup" || method === "insert") &&
                owners(checker, node).some(o => o.path === "base/identity/pair-index" && o.name === "PairIndex")
            ) {
                return;
            }
        }
        if (
            assigned(node) &&
            (ts.findAncestor(node, ts.isConstructorDeclaration) ||
                (ts.isCallExpression(parent.right) && parent.right.expression.getText() === "replace"))
        ) {
            return;
        }
        if (assigned(node) && takesRows(checker, node)) {
            return;
        }
        if (ts.isCallExpression(parent) && fromPrinter(checker, parent)) {
            return;
        }
        // C# uses integer ids to inspect an expression or extend the current block.
        if (
            (key === "expressions" || key === "blocks") &&
            indexed &&
            !assigned(parent) &&
            !indexedWalk(checker, parent)
        ) {
            return;
        }
    }
    fail(node, "output tree collection outside printer " + (key || "*"));
}

function member(checker, node, expr, key, reads, fail) {
    outputAccess(checker, node, expr, key, fail);
    if (key && !bodyReads.includes(key) && key !== "code" && key !== "operations" && key !== "rows") {
        return;
    }
    for (const { path, name } of owners(checker, expr)) {
        const owner = path + "." + name;
        if (
            privateModule(path) ||
            ((key === "code" || !key) &&
                (owner === "program/rows/body-list.BodyList" ||
                    owner === "core/bodies/function.Instance" ||
                    owner === "core/bodies/function.Closure"))
        ) {
            fail(node, "private proof access " + name + "." + (key || "*"));
        }
        if (queries.get(owner)?.includes(key) && ts.isCallExpression(node.parent) && node.parent.expression === node) {
            reads.add(key);
        }
    }
}

function inspect(source, checker, fail, reads) {
    function visit(node) {
        const specifier = specifierOf(node);
        if (specifier) {
            dependency(node, specifier, checker, fail);
        }
        if (ts.isImportSpecifier(node) || ts.isExportSpecifier(node)) {
            const issue = exposed(checker, checker.getSymbolAtLocation(node.name));
            if (issue) {
                fail(node, "private declaration " + issue);
            }
        } else if (ts.isPropertyAccessExpression(node)) {
            member(checker, node, node.expression, node.name.text, reads, fail);
        } else if (ts.isElementAccessExpression(node)) {
            const key = ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : "";
            member(checker, node, node.expression, key, reads, fail);
        } else if (ts.isObjectBindingPattern(node)) {
            for (const part of node.elements) {
                member(
                    checker,
                    part,
                    node,
                    part.dotDotDotToken ? "" : (part.propertyName ?? part.name).text,
                    reads,
                    fail,
                );
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(source);
}

// Only caller-supplied roots count. A public re-export of a private symbol
// must fail even if no writer happens to import that symbol today.
export function auditReaders(files, root) {
    const { program, sources } = loadReaders(files, root);
    const checker = program.getTypeChecker();
    const results = new Map();
    for (const file of sources.keys()) {
        const source = program.getSourceFile(file);
        const relativeName = relative(root, file).split(sep).join("/");
        if (!source) {
            throw new Error("Unread source " + relativeName);
        }
        const path = sharedPath(file);
        if (path && path !== "index") {
            continue;
        }
        const group = relativeName.startsWith("compilers/") ? relativeName.split("/")[1] : relativeName.split("/")[0];
        if (!results.has(group)) {
            results.set(group, { issues: [], reads: new Set(), files: 0 });
        }
        const result = results.get(group);
        result.files += 1;
        function fail(node, reason) {
            const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
            result.issues.push(relativeName + ":" + (line + 1) + " " + reason);
        }
        if (path === "index") {
            const entry = checker.getSymbolAtLocation(source);
            if (!entry) {
                throw new Error("No shared entry module");
            }
            for (const symbol of checker.getExportsOfModule(entry)) {
                const issue = exposed(checker, symbol);
                if (issue) {
                    fail(
                        symbol.declarations?.find(d => d.getSourceFile() === source) ?? source,
                        "public export " + symbol.name + " exposes " + issue,
                    );
                }
            }
        } else {
            inspect(source, checker, fail, result.reads);
        }
    }
    return results;
}
