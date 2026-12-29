import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";

// The structure of a part of the compiler. The frontend describes itself in structure.ts, and each backend itself.
export interface Rules {
    // The folders of the source in their order. A file imports only from its own folder and from earlier ones.
    readonly folders: readonly string[];
    // Whether the file may use a target that is not a source file: a path from the root, or the name of a package.
    outside(source: string, target: string): boolean;
    // Files in levels: a file imports none of its own level or of a later one.
    readonly levels: readonly (readonly string[])[];
    // Classes whose constants are compared by their label, each with the file that declares all of them. A repeated label
    // would make two choices of the language equal.
    readonly choices: ReadonlyMap<string, string>;
    // Vocabulary positions also have a single owner. Their labels live in the spelling tables.
    readonly positions?: ReadonlyMap<string, string>;
}

// The position of the folder, or -1. A file beside the folders comes after all of them.
function place(rules: Rules, path: string): number {
    const end = path.indexOf("/");
    return end < 0 ? rules.folders.length : rules.folders.indexOf(path.slice(0, end));
}

// The source file that is imported, or null for something else.
function edge(rules: Rules, source: string, path: string): string | null {
    const local = path.startsWith(".");
    const target = local ? posix.normalize(posix.join(posix.dirname(source), path)).replace(/\.js$/, ".ts") : path;
    if (rules.outside(source, target)) {
        return null;
    }
    const to = local ? place(rules, target) : -1;
    assert.ok(to >= 0 && to <= place(rules, source), source + " imports " + target);
    const level = (name: string): number => rules.levels.findIndex(names => names.includes(name));
    if (level(source) >= 0 && level(target) >= 0) {
        assert.ok(level(target) < level(source), source + " imports " + target);
    }
    return target;
}

// A file has one subject. One that is longer has a second one.
export function checkLength(file: string, source: string): void {
    const lines = source.split("\n").length - (source.endsWith("\n") ? 1 : 0);
    assert.ok(lines <= 1050, file + " has " + lines + " lines");
}

// A function of the interface is one row of data.
function mostInputs(tree: ts.SourceFile): number {
    return tree.fileName === "index.ts" ? 8 : 5;
}

function checkFunction(tree: ts.SourceFile, node: ts.SignatureDeclaration): void {
    const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line;
    const last = tree.getLineAndCharacterOfPosition(node.getEnd()).line;
    const where = tree.fileName + ":" + (line + 1);
    const inputs = node.parameters.filter(p => p.name.getText(tree) !== "this");
    assert.ok(inputs.length <= mostInputs(tree), where + " has " + inputs.length + " inputs");
    assert.ok(last - line < 120, where + " spans " + (last - line + 1) + " lines");
}

function discriminant(name: string): boolean {
    return /^(kind|tag|opcode|discriminant)$|(?:Kind|Tag|Opcode)$/.test(name);
}

function checkKind(tree: ts.SourceFile, node: ts.Node): void {
    const where = tree.fileName + ":" + (tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1);
    assert.ok(!ts.isEnumDeclaration(node), where + " declares an enum");
    if (ts.isClassDeclaration(node) && node.name && discriminant(node.name.text)) {
        for (const member of node.members) {
            if (!ts.isPropertyDeclaration(member) || !member.type) {
                continue;
            }
            assert.doesNotMatch(member.type.getText(tree), /^(?:string|number|u?int\d+)$/, where);
        }
    }
    if (ts.isPropertyDeclaration(node) || ts.isParameter(node) || ts.isVariableDeclaration(node)) {
        if (!ts.isIdentifier(node.name) || !discriminant(node.name.text)) {
            return;
        }
        if (node.type) {
            assert.doesNotMatch(node.type.getText(tree), /^(?:string|number|u?int\d+)$/, where);
        }
        if (node.initializer) {
            assert.ok(!ts.isLiteralExpression(node.initializer), where + " literal kind");
        }
    }
    if (ts.isTypeAliasDeclaration(node) && ts.isUnionTypeNode(node.type)) {
        for (const arm of node.type.types) {
            if (ts.isLiteralTypeNode(arm)) {
                assert.ok(arm.literal.kind === ts.SyntaxKind.NullKeyword, where);
            }
        }
    }
    if (!ts.isBinaryExpression(node)) {
        return;
    }
    for (const [value, other] of [
        [node.left, node.right],
        [node.right, node.left],
    ] as const) {
        if (!ts.isLiteralExpression(other)) {
            continue;
        }
        const expression = ts.isCallExpression(value) ? value.expression : value;
        const name = ts.isPropertyAccessExpression(expression) ? expression.name : expression;
        if (ts.isIdentifier(name)) {
            assert.ok(!discriminant(name.text), where + " switches on a literal kind");
        }
    }
}

// The file that declares a name which this one uses, or undefined.
function declaredIn(tree: ts.SourceFile, name: string): string | undefined {
    for (const row of tree.statements) {
        if (ts.isClassDeclaration(row) && row.name?.text === name) {
            return tree.fileName;
        }
        if (!ts.isImportDeclaration(row) || !ts.isStringLiteral(row.moduleSpecifier)) {
            continue;
        }
        const names = row.importClause?.namedBindings;
        if (names === undefined || !ts.isNamedImports(names) || !names.elements.some(item => item.name.text === name)) {
            continue;
        }
        return posix
            .normalize(posix.join(posix.dirname(tree.fileName), row.moduleSpecifier.text))
            .replace(/\.js$/, ".ts");
    }
    return undefined;
}

function checkChoice(rules: Rules, tree: ts.SourceFile, node: ts.NewExpression, labels: Set<string>): void {
    const name = node.expression.getText(tree);
    const position = rules.positions?.get(name);
    const owner = position ?? rules.choices.get(name);
    // Another class can have the same name in another file.
    if (owner === undefined || (declaredIn(tree, name) ?? owner) !== owner) {
        return;
    }
    assert.equal(tree.fileName, owner, name + " belongs to " + owner);
    const inputs: readonly ts.Expression[] = node.arguments ?? [];
    if (position !== undefined) {
        const input = inputs[0];
        assert.ok(inputs.length === 1 && input !== undefined, name + " needs exactly one vocabulary position");
        if (ts.isIdentifier(input) && input.text === "position" && name !== "Builtin") {
            return;
        }
        assert.ok(ts.isNumericLiteral(input), name + " needs a vocabulary position");
        const key = "position/" + Number(input.text);
        assert.ok(!labels.has(key), "Duplicate vocabulary position " + input.text);
        labels.add(key);
        return;
    }
    const texts = inputs.filter(row => ts.isStringLiteral(row));
    assert.ok(texts.length > 0, name + " needs a literal label");
    for (const [index, label] of texts.entries()) {
        const key = name + "/" + index + "/" + label.text;
        assert.ok(!labels.has(key), "Duplicate " + name + " label " + label.text);
        labels.add(key);
    }
}

// Every function of a source is short and has few inputs.
export function checkFunctions(file: string, source: string): void {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
    function visit(node: ts.Node): void {
        if (ts.isFunctionLike(node)) {
            checkFunction(tree, node);
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
}

// A declaration, its rules and its implementations form one unit in their folder.
export function directUnits(files: readonly string[]): Map<string, Set<string>> {
    const units = new Map<string, Set<string>>();
    for (const file of files) {
        const folder = posix.dirname(file);
        const name = posix.basename(file).replace(/(?:\.(?:test|rules|tsonic|d))?\.[^.]+$/, "");
        const entries = units.get(folder) ?? new Set<string>();
        entries.add(name);
        units.set(folder, entries);
        assert.ok(entries.size <= 20, folder + " has " + entries.size + " units, limit 20");
    }
    return units;
}

// Resolve paths in the test harness, without inspecting source text in test inputs.
function testPath(file: string, base: string, name: string): void {
    const path = posix.join("compilers/shared", base, name.replaceAll("\\", "/"));
    assert.ok(
        !name.startsWith("/") && path !== ".." && !path.startsWith("../"),
        file + " reads outside this repository through " + name,
    );
}

// Read actual imports, including types, without interpreting the programs in test strings.
export function relativeImports(file: string, text: string): string[] {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest),
        found: string[] = [];
    function visit(node: ts.Node): void {
        if ((ts.isNewExpression(node) || ts.isCallExpression(node)) && node.arguments?.length) {
            const first = node.arguments[0]!;
            const prefix = ts.isStringLiteralLike(first)
                ? first.text
                : ts.isTemplateExpression(first)
                  ? first.head.text
                  : "";
            const call = node.expression.getText(tree);
            if (call === "URL" && node.arguments[1]?.getText(tree) === "import.meta.url") {
                testPath(file, posix.dirname(file), decodeURIComponent(prefix));
            } else if (["join", "resolve"].includes(call) && first.getText(tree) === "import.meta.dirname") {
                const parts: string[] = [];
                for (const part of node.arguments.slice(1)) {
                    if (!ts.isStringLiteralLike(part)) {
                        break;
                    }
                    parts.push(part.text);
                }
                testPath(file, posix.dirname(file), parts.join("/"));
            } else if (["readFile", "readFileSync", "readdir", "readdirSync"].includes(call) && prefix) {
                testPath(file, ".", prefix);
            }
        }
        if (
            (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
            node.moduleSpecifier &&
            ts.isStringLiteral(node.moduleSpecifier)
        ) {
            found.push(node.moduleSpecifier.text);
        }
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const first = node.arguments[0];
            if (first && ts.isStringLiteralLike(first)) {
                found.push(first.text);
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return found.filter(name => name.startsWith("./") || name.startsWith("../"));
}

export function checkTestImports(files: string[], supplied: ReadonlySet<string>): void {
    for (const file of files) {
        if (!/\.(?:[cm]?js|ts)$/.test(file)) {
            continue;
        }
        for (const name of relativeImports(file, readFileSync(file, "utf8"))) {
            testPath(file, posix.dirname(file), name);
            const path = posix.join(posix.dirname(file), name);
            const suffix = file.endsWith(".d.ts") ? ".d.ts" : ".ts";
            const extension = posix.extname(path);
            const target =
                file.endsWith(".ts") && (extension === ".js" || extension === "")
                    ? path.slice(0, path.length - extension.length) + suffix
                    : path;
            assert.ok(
                supplied.has(target) ||
                    statSync(target, { throwIfNoEntry: false })?.isFile() ||
                    (extension === ".js" && path !== target && statSync(path, { throwIfNoEntry: false })?.isFile()),
                file + " imports absent " + name + " (" + target + ")",
            );
        }
    }
}

// Target decisions walk the reached operations of Verified. A dense structural walk names its full extent.
function checkCount(file: string, count: ts.CallExpression): void {
    const parent = count.parent;
    if (ts.isCallExpression(parent) && ts.isIdentifier(parent.expression) && parent.expression.text === "zeros") {
        return;
    }
    assert.ok(
        ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) && parent.name.text === "allOperations",
        file + " must use Verified.nextReached or explicitly name allOperations",
    );
}

function checkWalk(file: string, node: ts.PropertyAccessExpression): void {
    const use = node.parent;
    if (node.name.text === "operationCount") {
        assert.ok(ts.isCallExpression(use) && use.expression === node, file + " aliases operationCount");
        return checkCount(file, use);
    }
    if (ts.isCallExpression(use) && use.expression === node) {
        return;
    }
    assert.notEqual(node.name.text, "reached", file + " must ask Verified.reached about an operation");
    if (node.name.text !== "operations") {
        return;
    }
    assert.ok(ts.isPropertyAccessExpression(use) && ts.isCallExpression(use.parent), file + " aliases operations");
    if (use.name.text !== "at") {
        checkCount(file, use.parent);
    }
}

// The files that this one imports. It throws at the first thing that breaks a rule.
export function inspect(rules: Rules, file: string, source: string): string[] {
    return inspectFile(rules, file, source, null);
}

function inspectFile(rules: Rules, file: string, source: string, missing: Set<string> | null): string[] {
    const reader = rules.folders.includes("emit") || /^program\/(targets|rows|loans|reads)\//.test(file);
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, reader, ts.ScriptKind.TS);
    const dependencies: string[] = [];
    const labels = new Set<string>();
    function visit(node: ts.Node): void {
        if (reader && ts.isPropertyAccessExpression(node)) {
            checkWalk(file, node);
        }
        if (ts.isClassDeclaration(node) && node.name) {
            if (missing && tree.statements.includes(node)) {
                missing.delete(file + ":" + node.name.text);
            }
            if (node.name.text.endsWith("Domain") && !node.members.length) {
                assert.fail(file + " needs an actual row type for " + node.name.text);
            }
        }
        if (ts.isNewExpression(node)) {
            checkChoice(rules, tree, node, labels);
        }
        if (
            (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
            node.moduleSpecifier &&
            ts.isStringLiteral(node.moduleSpecifier)
        ) {
            const target = edge(rules, file, node.moduleSpecifier.text);
            if (target !== null) {
                dependencies.push(target);
            }
        }
        if (ts.isFunctionLike(node)) {
            checkFunction(tree, node);
        }
        checkKind(tree, node);
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return dependencies;
}

// All files of the folders, and that no file imports itself through others.
export function checkStructure(rules: Rules, files: ReadonlyMap<string, string>): void {
    const missing = new Set<string>();
    for (const [name, file] of [...rules.choices, ...(rules.positions ?? [])]) {
        missing.add(file + ":" + name);
    }
    const active = new Set<string>();
    const complete = new Set<string>();
    function follow(file: string): void {
        if (complete.has(file)) {
            return;
        }
        assert.ok(!active.has(file), "Import cycle " + [...active, file].join(" -> "));
        active.add(file);
        const source = files.get(file);
        assert.ok(source !== undefined, "Missing " + file);
        for (const dependency of inspectFile(rules, file, source, missing)) {
            follow(dependency);
        }
        active.delete(file);
        complete.add(file);
    }
    for (const file of files.keys()) {
        assert.ok(place(rules, file) >= 0, file + " is in a folder without a place in the order");
        follow(file);
    }
    assert.deepEqual([...missing], [], "Missing class declarations at their listed owners");
}
