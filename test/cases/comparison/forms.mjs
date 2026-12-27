import { isDeepStrictEqual } from "node:util";
// The forms of the language that 0.2.0 refuses because it does not have them. A difference has such a form as its reason only if
// the first finding that 0.2.0 alone has stands exactly at the form. Each one names the sentence of the design that brings it.
import ts from "typescript";

const part = "low-level design 20, section ";
const isFunction = node => ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isMethodSignature(node);
const isOpen = node => isFunction(node) && node.type === undefined;
const isPattern = node => ts.isObjectBindingPattern(node) || ts.isArrayBindingPattern(node);
const isTarget = node => ts.isObjectLiteralExpression(node) && ts.isBinaryExpression(node.parent) && node.parent.left === node;

// The names of the language that 0.2.0 does not know.
const names = [
    { of: ["attr", "inline", "align", "cname", "deprecated"], says: "0.2.0 has no attribute markers (low-level design 27)." },
    { of: ["Map", "Set"], says: "0.2.0 has no `Map` and no `Set` (low-level design 18, section 4)." },
    { of: ["Slice"], says: "0.2.0 has no `Slice` (low-level design 17, section 2)." },
    { of: ["Indexed"], says: "0.2.0 has no `Indexed` (low-level design 15, section 1)." },
    { of: ["Unknown"], says: "0.2.0 has no `Unknown` (low-level design 15, section 6)." },
    { of: ["replace"], says: "\"`replace(place, value)` is new\" (high-level design, section 11)." },
    { of: ["ast", "TypeAst", "FunctionAst", "TypeReference", "RecordType"],
        says: "`ast` and the classes of its nodes are new (low-level design 22)." },
    { of: ["code"], says: "`code<F>({ text, types })` is new (low-level design 23)." },
];

function inBound(node) {
    const outer = ts.isIntersectionTypeNode(node.parent) ? node.parent : node;
    return ts.isTypeParameterDeclaration(outer.parent) && outer.parent.constraint === outer;
}

// A function without a written result whose name stands here.
function callsOpen(node, file) {
    return ts.isIdentifier(node) && file.statements.some(row => ts.isFunctionDeclaration(row) && isOpen(row) && row.name?.text === node.text);
}

const kind = ts.SyntaxKind;
const signs = [kind.AsteriskAsteriskToken, kind.AsteriskAsteriskEqualsToken, kind.PlusPlusToken, kind.MinusMinusToken,
    kind.GreaterThanGreaterThanGreaterThanToken, kind.GreaterThanGreaterThanGreaterThanEqualsToken];
// 0.2.0 reads the beginning of these as another sign, and its finding is at the `=`.
const isShort = node => [kind.QuestionQuestionEqualsToken, kind.AmpersandAmpersandEqualsToken, kind.BarBarEqualsToken].includes(node.kind);
const nameOf = row => ts.isConstructorDeclaration(row) ? "constructor" : ts.isMethodDeclaration(row) || ts.isMethodSignature(row) ? row.name.getText() : null;

// The name of a method, or the word `constructor`, of which the class or the interface has several.
function isSeveral(node) {
    const row = node.parent, name = row && nameOf(row);
    return Boolean(name) && node.getText() === name && row.parent.members.filter(other => nameOf(other) === name).length > 1;
}

// The first one that fits is the reason. `now` is the code of the finding that takes the place of the old one.
const forms = [
    { codes: ["SYN03"], at: node => ts.isIdentifier(node) && node.text === "attr" && ts.isCallExpression(node.parent)
        && node === node.parent.expression && ts.isExpressionStatement(node.parent.parent) && ts.isSourceFile(node.parent.parent.parent),
        says: "A directive stands just before its declaration (low-level design 27)." },
    { codes: ["SYN03"], at: node => ts.isTypeLiteralNode(node) && inBound(node),
        says: "\"A record or a class fits if it has these public fields with exactly these types\" (" + part + "6)." },
    { codes: ["SYN03"], at: node => node.kind === ts.SyntaxKind.BarToken && ts.isUnionTypeNode(node.parent) && inBound(node.parent),
        says: "A bound can be a union of numeric types (low-level design 05, section 9)." },
    { codes: ["KIND01"], at: node => ts.isTypeReferenceNode(node) && inBound(node),
        says: "An alias in a bound can be a union of numeric types or an interface (low-level design 05, section 9)." },
    { codes: ["SIG08", "SYN03", "SYN06"], at: node => ts.isTypeLiteralNode(node),
        says: "\"Two record types are the same if they have the same names of fields with the same types\" (" + part + "1)." },
    { codes: ["SYN03", "SYN06"], at: node => isPattern(node) || isTarget(node),
        says: "`const { name, age: years } = person;` takes a value apart, also in inputs, loops and assignments (" + part + "7)." },
    { codes: ["SYN03", "SYN06"], at: node => ts.isObjectLiteralExpression(node),
        says: "\"If a record type is expected, the literal has exactly its fields\", and otherwise it has the types of its values (" + part + "2)." },
    { codes: ["SYN06"], at: node => ts.isSwitchStatement(node), says: "A `switch` goes over the members of a union (" + part + "5)." },
    { codes: ["BIND04"], at: node => ts.isIdentifier(node) && node.text === "has" && ts.isCallExpression(node.parent) && node.parent.expression === node,
        says: "\"`has` is a name of the language like `is`\" (" + part + "4)." },
    ...names.map(({ of, says }) => ({ codes: ["BIND02", "BIND04"], at: node => ts.isIdentifier(node) && of.includes(node.text), says })),
    { codes: ["SYN03"], at: (node, file, start) => isOpen(node) && start === (node.body === undefined ? node.end - 1 : node.body.getStart(file)),
        says: "\"The result is the union of the types of the `return` expressions that can be reached\", or it has to be written (" + part + "8)." },
    { codes: ["BIND04"], at: callsOpen, says: "0.2.0 refuses the function, because its result is not written (" + part + "8)." },
    { codes: ["ARROW01"], at: node => ts.isArrowFunction(node) && node.type === undefined && node.parameters.every(row => row.type !== undefined),
        says: "\"An arrow whose inputs are known, and that has no written and no expected result, gets it from its body\" (" + part + "8)." },
    { codes: ["SYN03"], at: node => ts.isIdentifier(node) && ts.isPropertyDeclaration(node.parent) && node.parent.name === node && ts.isStatic(node.parent),
        says: "A class can have constants (low-level design 13, \"Constants of a class\")." },
    { codes: ["BIND01", "IMPL02"], at: isSeveral, says: "A class can have several constructors and methods of one name (generics, \"Several constructors\")." },
    { codes: ["SYN06"], at: node => ts.isDoStatement(node), says: "0.2.0 has no `do` (low-level design 02, section 8)." },
    { codes: ["SYN03"], at: node => ts.isLabeledStatement(node.parent) && node.kind === kind.ColonToken
        || ts.isBreakOrContinueStatement(node.parent) && node.parent.label === node, says: "0.2.0 has no labels (low-level design 02, section 8)." },
    { codes: ["SYN06"], at: node => signs.includes(node.kind), says: "0.2.0 has no `**`, `++`, `--` and `>>>` (low-level design 02, section 8)." },
    { codes: ["SYN03"], at: (node, file, start) => isShort(node) && start === node.end - 1,
        says: "0.2.0 has no `??=`, `&&=` and `||=` (low-level design 02, section 8)." },
    { codes: ["SYN03"], at: node => node.kind === kind.DotDotDotToken, says: "0.2.0 has no `...` in inputs (generics, \"Remaining inputs\")." },
    { codes: ["SYN03"], at: node => node.kind === kind.EqualsToken && ts.isTypeParameterDeclaration(node.parent),
        says: "A type parameter can have a default (generics, \"Default types\")." },
    { codes: ["SYN03", "SYN06"], at: node => node.kind === kind.AsteriskToken && [kind.ExportDeclaration, kind.NamespaceExport, kind.NamespaceImport].includes(node.parent.kind),
        says: "0.2.0 has no `*` in imports and exports (low-level design 13)." },
    { codes: ["FIELD04"], at: node => ts.isIdentifier(node) && ["replace", "replaceAll"].includes(node.text) && ts.isPropertyAccessExpression(node.parent),
        says: "0.2.0 has no `replace` and `replaceAll` for texts (low-level design 18)." },
    { codes: ["LINK01"], now: "LINK07", at: node => ts.isStringLiteral(node) && ts.isImportDeclaration(node.parent),
        says: "\"An import without an owner is LINK07 with the reason\" (low-level design 13, section 6)." },
];

const same = (one, other) => one.code === other.code && one.start === other.start && one.end === other.end && isDeepStrictEqual(one.module, other.module);

function* nodesAt(node, file, start) {
    if (node.getStart(file) > start || node.end <= start) return;
    yield node;
    for (const child of node.getChildren(file)) yield* nodesAt(child, file, start);
}

const parsed = ({ text, bytes }) => ts.createSourceFile("project.ts", text ?? Buffer.from(bytes).toString(), ts.ScriptTarget.Latest, true);

function* allNodes(node, file) {
    yield node;
    for (const child of node.getChildren(file)) yield* allNodes(child, file);
}

// 0.2.0 stops at the import of a module that it cannot read, and does not say what it found there. So this is the first form of its syntax
// that one of the other modules has.
function unread(modules) {
    const syntax = forms.filter(({ codes }) => codes.some(code => code.startsWith("SYN")));
    for (const file of modules.filter(row => (row.text ?? row.bytes) !== undefined).map(parsed)) {
        for (const node of file.statements.flatMap(row => [...allNodes(row, file)])) {
            const found = syntax.find(({ at }) => at(node, file, node.getStart(file)));
            if (found) return found.says;
        }
    }
    return null;
}

// The sentence for the difference between two outcomes of a project, or null. A finding has the key of its module.
export function formOf(modules, released, current) {
    const alone = released.refused?.find(row => !(current.refused ?? []).some(other => same(row, other)));
    const module = alone && modules.find(row => isDeepStrictEqual([row.instance, row.module], alone.module));
    if (!module) return null;
    const file = parsed(module);
    const nodes = [...nodesAt(file, file, alone.start)], found = forms.find(({ codes, now, at }) => codes.includes(alone.code)
        && (now === undefined || current.refused?.some(row => row.code === now && row.start === alone.start && isDeepStrictEqual(row.module, alone.module)))
        && nodes.some(node => (node.getStart(file) === alone.start || isOpen(node) || isShort(node)) && at(node, file, alone.start)));
    return found?.says ?? (alone.code === "LINK01" ? unread(modules.filter(row => row !== module)) : null);
}
