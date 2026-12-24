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

// The first one that fits is the reason. `now` is the code of the finding that takes the place of the old one.
const forms = [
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
    { codes: ["LINK01"], now: "LINK07", at: node => ts.isStringLiteral(node) && ts.isImportDeclaration(node.parent),
        says: "\"An import without an owner is LINK07 with the reason\" (low-level design 13, section 6)." },
];

const same = (one, other) => one.code === other.code && one.start === other.start && one.end === other.end && String(one.module) === String(other.module);

function* nodesAt(node, file, start) {
    if (node.getStart(file) > start || node.end <= start) return;
    yield node;
    for (const child of node.getChildren(file)) yield* nodesAt(child, file, start);
}

// The sentence for the difference between two outcomes of a project, or null. A finding has the key of its module.
export function formOf(modules, released, current) {
    const alone = released.refused?.find(row => !(current.refused ?? []).some(other => same(row, other)));
    const module = alone && modules.find(row => String([row.instance, row.module]) === String(alone.module));
    if (!module) return null;
    const file = ts.createSourceFile("project.ts", module.text ?? Buffer.from(module.bytes).toString(), ts.ScriptTarget.Latest, true);
    const nodes = [...nodesAt(file, file, alone.start)], found = forms.find(({ codes, now, at }) => codes.includes(alone.code)
        && (now === undefined || current.refused?.some(row => row.code === now && row.start === alone.start))
        && nodes.some(node => (node.getStart(file) === alone.start || isOpen(node)) && at(node, file, alone.start)));
    return found?.says ?? null;
}
