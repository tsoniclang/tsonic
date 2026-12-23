import assert from "node:assert/strict";
import { posix } from "node:path";
import ts from "typescript";

const stages = ["base", "source", "diagnostics", "syntax", "names", "types", "signatures", "flow", "typing", "core", "lowering", "verify", "instances", "evaluate", "program", "project", "public"];

// The external declarations are supplied by the reviewed bootstrap package.
function stage(path: string): number {
    return stages.indexOf(path.slice(0, path.indexOf("/")));
}

// Section 7 of the signature design. Peers at the same level do not
// import one another. Type-only imports and re-exports use this check too.
const signatureOrder = [
    ["publication"],
    ["kinds"],
    ["named-types", "requests"],
    ["ranges"],
    ["annotations"],
    ["contracts"],
    ["applications"],
    ["completed"],
].flatMap((group, level) => group.map(name => ["signatures/" + name + ".ts", level] as const));
const signatureLevel = new Map(signatureOrder);

function edge(source: string, path: string): string {
    const target = posix.normalize(posix.join(posix.dirname(source), path)).replace(/\.js$/, ".ts");
    if (!target.startsWith("platform/")) {
        assert.ok(stage(target) >= 0 && stage(target) <= stage(source), source + " imports " + target);
    }
    const from = signatureLevel.get(source);
    const to = signatureLevel.get(target);
    if (from !== undefined && to !== undefined) assert.ok(to < from, source + " imports " + target);
    return target;
}

function checkFunction(tree: ts.SourceFile, node: ts.SignatureDeclaration): void {
    const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line;
    const last = tree.getLineAndCharacterOfPosition(node.getEnd()).line;
    const where = tree.fileName + ":" + (line + 1);
    const inputs = node.parameters.filter(p => p.name.getText(tree) !== "this");
    assert.ok(inputs.length <= 5, where + " has " + inputs.length + " inputs");
    assert.ok(last - line < 60, where + " spans " + (last - line + 1) + " lines");
}

function discriminant(name: string): boolean {
    return /^(kind|tag|opcode|discriminant)$|(?:Kind|Tag|Opcode)$/.test(name);
}

function checkKind(tree: ts.SourceFile, node: ts.Node): void {
    const where = tree.fileName + ":" + (tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1);
    assert.ok(!ts.isEnumDeclaration(node), where + " declares an enum");
    if (ts.isClassDeclaration(node) && node.name && discriminant(node.name.text)) {
        for (const member of node.members) {
            if (!ts.isPropertyDeclaration(member) || !member.type) continue;
            assert.doesNotMatch(member.type.getText(tree), /^(?:string|number|u?int\d+)$/, where);
        }
    }
    if (ts.isPropertyDeclaration(node) || ts.isParameter(node) || ts.isVariableDeclaration(node)) {
        if (!ts.isIdentifier(node.name) || !discriminant(node.name.text)) return;
        if (node.type) assert.doesNotMatch(node.type.getText(tree), /^(?:string|number|u?int\d+)$/, where);
        if (node.initializer) assert.ok(!ts.isLiteralExpression(node.initializer), where + " literal kind");
    }
    if (ts.isTypeAliasDeclaration(node) && ts.isUnionTypeNode(node.type)) {
        for (const arm of node.type.types) {
            if (ts.isLiteralTypeNode(arm)) assert.ok(arm.literal.kind === ts.SyntaxKind.NullKeyword, where);
        }
    }
    if (!ts.isBinaryExpression(node)) return;
    for (const [value, other] of [[node.left, node.right], [node.right, node.left]] as const) {
        if (!ts.isLiteralExpression(other)) continue;
        const expression = ts.isCallExpression(value) ? value.expression : value;
        const name = ts.isPropertyAccessExpression(expression) ? expression.name : expression;
        if (ts.isIdentifier(name)) assert.ok(!discriminant(name.text), where + " switches on a literal kind");
    }
}

// These values use their public name for equality. A repeated label would
// silently collapse two distinct language choices.
const choices = new Map([
    ["Terminal", "syntax/terminals.ts"],
    ["NumericOperator", "syntax/operators.ts"],
    ["StandardModule", "names/standard.ts"],
    ["NumericDomain", "names/standard.ts"],
    ["Library", "names/standard.ts"],
    ["ThreadCapability", "names/standard.ts"],
    ["TransferCapability", "names/standard.ts"],
    ["Qualifier", "names/core.ts"],
    ["Decoration", "names/core.ts"],
    ["Operation", "names/core.ts"],
    ["Builtin", "types/domains.ts"],
    ["ConversionRule", "types/domains.ts"],
    ["ArithmeticPolicy", "types/operators.ts"],
    ["Fault", "types/operators.ts"],
    ["AnnotationRole", "signatures/requests.ts"],
    ["OriginExtent", "types/origins.ts"],
    ["ResultMode", "types/origins.ts"],
    ["BuiltIn", "core/call.ts"],
    ["PlainSubject", "types/operators.ts"],
    ["Relation", "types/operators.ts"],
    ["EdgeWay", "core/edge.ts"],
    ["Resource", "evaluate/account.ts"],
    ["LoopPart", "core/walk.ts"],
    ["LoopNext", "core/walk.ts"],
    ["OriginRole", "core/origin.ts"],
    ["SlotUse", "core/slot.ts"],
    ["GuardPart", "verify/frames.ts"],
    ["BodyForm", "core/function.ts"],
    ["StepForm", "flow/regions.ts"],
    ["Route", "flow/routes.ts"],
    ["Influence", "typing/dependencies.ts"],
    ["Stage", "typing/dependencies.ts"],
    ["ResourceOperation", "typing/expressions.ts"],
]);

function checkChoice(tree: ts.SourceFile, node: ts.NewExpression, labels: Set<string>): void {
    const name = node.expression.getText(tree);
    const owner = choices.get(name);
    if (!owner) return;
    assert.equal(tree.fileName, owner, name + " belongs to " + owner);
    const length = name === "NumericDomain" ? 2 : 1;
    for (let index = 0; index < length; index++) {
        const label = node.arguments?.[index];
        assert.ok(label && ts.isStringLiteral(label), name + " needs a literal label");
        const key = name + "/" + index + "/" + label.text;
        assert.ok(!labels.has(key), "Duplicate " + name + " label " + label.text);
        labels.add(key);
    }
}

export function inspect(file: string, source: string): string[] {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
    const dependencies: string[] = [];
    const labels = new Set<string>();
    function visit(node: ts.Node): void {
        if (ts.isClassDeclaration(node) && node.name && node.name.text.endsWith("Domain") && !node.members.length) {
            assert.fail(file + " needs an actual row type for " + node.name.text);
        }
        if (ts.isNewExpression(node)) checkChoice(tree, node, labels);
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
                dependencies.push(edge(file, node.moduleSpecifier.text));
            }
        }
        if (ts.isFunctionLike(node)) checkFunction(tree, node);
        checkKind(tree, node);
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return dependencies;
}

export function checkStructure(files: Map<string, string>): void {
    const active = new Set<string>();
    const complete = new Set<string>();
    function follow(file: string): void {
        if (complete.has(file) || file.startsWith("platform/")) return;
        assert.ok(!active.has(file), "Import cycle " + [...active, file].join(" -> "));
        active.add(file);
        const source = files.get(file);
        assert.ok(source !== undefined, "Missing " + file);
        for (const dependency of inspect(file, source)) follow(dependency);
        active.delete(file);
        complete.add(file);
    }
    for (const file of files.keys()) if (stage(file) >= 0) follow(file);
}
