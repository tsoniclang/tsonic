import assert from "node:assert/strict";
import { test } from "node:test";
import type { AstReader, Node } from "@tsoniclang/tsts";
import { accepted, entry, project } from "./project.ts";

function descendants(ast: AstReader, root: Node) {
    const nodes: Node[] = [];
    function visit(node: Node): void {
        nodes.push(node);
        ast.forEachChild(node, child => {
            if (child) visit(child);
        });
    }
    visit(root);
    return nodes;
}

function inspect(source: string) {
    const program = accepted(project(source));
    const file = program.getSourceFile(entry);
    if (!file) assert.fail("Entry not published");
    const { ast, checker } = program.getSourceFileQueries(file);
    const nodes = descendants(ast, file);
    function written(node: Node | undefined) {
        if (!node) return undefined;
        const range = ast.authoredRange(node);
        if (range.kind !== "authored") assert.fail("Expected an authored node");
        return source.slice(range.start, range.end);
    }
    return { nodes, ast, checker, written };
}

test("a re-export and a typed lookalike share a signature, not the declaration of the callee", () => {
    const input = project(`
        import { forwarded as use } from "./facade";
        declare const fake: typeof use;
        use(1);
        fake(1);
    `);
    input.files.set("/src/facade.ts", 'export { original as forwarded } from "./source";');
    input.files.set("/src/source.d.ts", "export declare function original(value:number):number;");
    const program = accepted(input);
    const file = program.getSourceFile(entry);
    const library = program.getSourceFile("/src/source.d.ts");
    if (!file || !library) assert.fail("Missing project files");
    const { ast, checker } = program.getSourceFileQueries(file);
    const original = ast.statements(library)[0];
    if (!original) assert.fail("Missing export");
    const otherProgram = accepted(input);
    const independent = otherProgram.getSourceFile("/src/source.d.ts");
    if (!independent) assert.fail("Missing independent export");
    const otherOriginal = otherProgram.ast.statements(independent)[0];
    assert.ok(otherOriginal && original !== otherOriginal);
    const references = descendants(ast, file).filter(node =>
        ast.is.IsIdentifier(node) && ast.is.IsCallExpression(ast.parent(node)));
    assert.equal(references.length, 2);
    const selected = references.map(reference => {
        const answer = checker.getResolvedCallInfo(ast.parent(reference), () => null);
        if (answer.kind !== "complete") assert.fail("Missing application");
        assert.ok(checker.getSignatureDeclaration(answer.value.selectedSignature) === original);
        const callee = answer.value.sourceCallee;
        assert.ok(callee.expression === reference);
        return callee.selectedDeclaration;
    });
    const alias = checker.getSymbolAtLocation(references[0]);
    const local = checker.getSymbolAtLocation(references[1]);
    if (!alias || !local) assert.fail("Missing callee symbol");
    const endpoint = checker.getAliasedSymbol(alias);
    assert.ok(endpoint && checker.getSymbolDeclarations(endpoint).includes(original));
    const declarations = checker.getSymbolDeclarations(local);
    assert.equal(declarations.length, 1);
    assert.ok(ast.is.IsVariableDeclaration(declarations[0]) && declarations[0] !== original);
    assert.ok(selected[0] === original && selected[0] !== otherOriginal);
    assert.ok(selected[1] === declarations[0] && selected[1] !== original);
    if (!otherOriginal) assert.fail("Missing independent declaration");
    assert.throws(() => checker.getSymbolAtLocation(otherOriginal), /exact syntax node/);
});

test("generic inference and narrowing come from the same checked uses", () => {
    const { ast, checker, nodes, written } = inspect(`
        function identity<T>(value:T):T { return value; }
        function read(input: number|string) {
            if (typeof input === "number") return identity(input);
            return identity(input);
        }
    `);
    const calls = nodes.filter(ast.is.IsCallExpression);
    const answers = calls.map(call => {
        assert.equal(written(call), "identity(input)");
        const type = checker.getTypeAtLocation(call);
        if (!type) assert.fail("Missing instantiated type");
        return checker.typeToString(type);
    });
    assert.deepEqual(answers, ["number", "string"]);
});

test("a real package specifier resolves; an ordinary identical string has no module identity", () => {
    const input = project('import { n } from "numbers"; const tag = "numbers"; export const result = n;');
    input.files.set("/src/node_modules/numbers/package.json",
        JSON.stringify({ name: "numbers", version: "2.3.4", types: "index.d.ts" }));
    const path = "/src/node_modules/numbers/index.d.ts";
    input.files.set(path, "export declare const n: number;");
    const checked = accepted(input);
    const file = checked.getSourceFile(entry);
    const declaration = checked.getSourceFile(path);
    if (!file || !declaration) assert.fail("Missing package files");
    const [specifier, tag] = descendants(checked.ast, file).filter(checked.ast.is.IsStringLiteral);
    if (!specifier || !tag) assert.fail("Missing string references");
    const id = checked.getCheckedModulePackage(specifier);
    assert.equal(id?.name, "numbers");
    assert.equal(id?.version, "2.3.4");
    assert.ok(checked.resolveModuleSourceFile(specifier) === declaration);
    assert.equal(checked.getCheckedModulePackage(tag), undefined);
    assert.equal(checked.resolveModuleSourceFile(tag), undefined);
});

test("an optional overloaded method preserves the selected declaration and exact acquisition stop", () => {
    const { ast, checker, nodes, written } = inspect(`
        interface Source { read(value:string):string; read(value:number):number; }
        declare const source: Source | undefined;
        source?.read(1);
        source?.read("one");
    `);
    const calls = nodes.filter(ast.is.IsCallExpression);
    assert.equal(calls.length, 2);
    const stop = { reason: "no admission" };
    let admissions = 0;
    const refused = checker.getResolvedCallInfo(calls[0], () => {
        admissions++;
        return stop;
    });
    assert.ok(refused.kind === "refused" && refused.stop === stop);
    assert.equal(admissions, 1);
    const selected = calls.map(call => {
        const outcome = checker.getResolvedCallInfo(call, () => null);
        if (outcome.kind !== "complete") assert.fail("No overload");
        const { optionalChain, selectedSignature: signature } = outcome.value;
        assert.ok(outcome.value.call === call);
        assert.equal(optionalChain, true);
        return written(checker.getSignatureDeclaration(signature));
    });
    assert.deepEqual(selected, ["read(value:number):number;", "read(value:string):string;"]);
});

test("an omitted argument, explicit undefined and one spread binding two formals stay distinct", () => {
    const { ast, checker, nodes, written } = inspect(`
        function take<Value>(value:Value, name="x"){return value;}
        take(1);
        take(1,undefined);
        take(...([1,"s"] as const));
    `);
    const mappings = nodes.filter(ast.is.IsCallExpression).map(call => {
        const answer = checker.getResolvedCallInfo(call, () => null);
        if (answer.kind !== "complete") assert.fail("Missing application");
        const selection = answer.value;
        assert.equal(selection.sourceSelectedSignatureParameters.length, 2);
        return {
            written: selection.sourceArguments.map(argument => written(argument.expression)),
            bindings: selection.sourceArgumentBindings.map(argument =>
                [argument.sourceParameterIndex, argument.sourceArgumentIndex, argument.effectiveArgumentIndex]),
        };
    });
    assert.deepEqual(mappings, [
        { written: ["1"], bindings: [[0, 0, 0]] },
        { written: ["1", "undefined"], bindings: [[0, 0, 0], [1, 1, 1]] },
        { written: ['...([1,"s"] as const)'], bindings: [[0, 0, 0], [1, 0, 1]] },
    ]);
});

test("property and element accesses select independent read and write declarations", () => {
    const { ast, checker, nodes, written } = inspect(`
        interface Pair { get value():number; set value(v:number|string); }
        declare const pair:Pair;
        const read=pair.value; pair.value="x"; pair["value"]+=1;
    `);
    const accesses = nodes.filter(node =>
        ast.is.IsPropertyAccessExpression(node) || ast.is.IsElementAccessExpression(node));
    const selected = accesses.map(access => {
        const result = ast.is.IsPropertyAccessExpression(access)
            ? checker.getResolvedPropertyAccessInfo(access, () => null)
            : checker.getResolvedElementAccessInfo(access, () => null);
        if (result.kind !== "complete") assert.fail(result.kind);
        const answer = result.value;
        return [answer.accessMode, written(answer.selectedReadDeclaration), written(answer.selectedWriteDeclaration)];
    });
    const getter = "get value():number;";
    const setter = "set value(v:number|string);";
    assert.deepEqual(selected, [
        ["read", getter, undefined],
        ["write", undefined, setter],
        ["read-write", getter, setter],
    ]);
});

test("assertion syntax preserves one actual call and never replaces an authored runtime guard", () => {
    const { ast, nodes, written } = inspect(`
        declare function next(): string | undefined;
        type Source = typeof next;
        const actual = next()! satisfies string;
        if (typeof actual !== "string") throw actual;
    `);
    const sites = (matches: (node: Node) => boolean) => nodes.filter(matches).map(written);
    assert.deepEqual(sites(ast.is.IsCallExpression), ["next()"]);
    assert.deepEqual(sites(ast.is.IsNonNullExpression), ["next()!"]);
    assert.deepEqual(sites(ast.is.IsSatisfiesExpression), ["next()! satisfies string"]);
    assert.deepEqual(sites(ast.is.IsTypeQueryNode), ["typeof next"]);
    assert.deepEqual(sites(ast.is.IsTypeOfExpression), ["typeof actual"]);
    assert.deepEqual(sites(ast.is.IsThrowStatement), ["throw actual;"]);
});
