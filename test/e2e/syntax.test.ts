import assert from "node:assert/strict";
import { test } from "node:test";
import type { CheckedFile, Node } from "@tsoniclang/tsts";
import { accepted, descendants, entry, project, rejected } from "./project.ts";

function invocation(view: CheckedFile, site: Node | undefined) {
    const use = site && view.read(site);
    if (!use || use.operation.kind !== "invocation") assert.fail("Expected a checked call");
    assert.ok(use.node === site);
    return use.operation.call;
}

function inspect(source: string) {
    const program = accepted(project(source));
    const file = program.getSourceFile(entry);
    if (!file) assert.fail("Entry not published");
    const view = program.getSourceFileQueries(file);
    const { ast } = view;
    const nodes = descendants(ast, file);
    function written(node: Node | undefined) {
        if (!node) return undefined;
        const range = ast.authoredRange(node);
        if (range.kind !== "authored") assert.fail("Expected an authored node");
        return source.slice(range.start, range.end);
    }
    return { nodes, ast, view, written };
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
    const view = program.getSourceFileQueries(file);
    const { ast } = view;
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
    const [alias, local] = references.map(reference => {
        const selected = invocation(view, ast.parent(reference));
        assert.ok(selected.declaration === original && selected.callee === reference);
        const operation = view.read(reference)?.operation;
        if (operation?.kind !== "reference") assert.fail("Missing callee reference");
        return operation.binding;
    });
    if (!alias || !local) assert.fail("Missing selected callee");
    assert.ok(alias.symbol !== local.symbol);
    assert.ok(alias.declarations.includes(original));
    assert.ok(alias.declaration === original && alias.declaration !== otherOriginal);
    assert.ok(alias.aliases.some(node => ast.getSourceFile(node) === file));
    assert.equal(local.declarations.length, 1);
    assert.ok(ast.is.IsVariableDeclaration(local.declaration) && local.declaration !== original);
    assert.equal(local.aliases.length, 0);
    if (!otherOriginal) assert.fail("Missing independent declaration");
    assert.throws(() => view.read(otherOriginal), /exact syntax node/);
});

test("generic inference and narrowing come from the same checked uses", () => {
    const { ast, view, nodes, written } = inspect(`
        function identity<T>(value:T):T { return value; }
        function read(input: number|string) {
            if (typeof input === "number") return identity(input);
            return identity(input);
        }
    `);
    const calls = nodes.filter(ast.is.IsCallExpression);
    const answers = calls.map(call => {
        assert.equal(written(call), "identity(input)");
        const type = view.read(call)?.type;
        if (!type) assert.fail("Missing instantiated type");
        return view.typeToString(type);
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

test("an optional overloaded method preserves the selected declaration and receiver without a second checker", () => {
    const { ast, view, nodes, written } = inspect(`
        interface Source { read(value:string):string; read(value:number):number; }
        declare const source: Source | undefined;
        source?.read(1);
        source?.read("one");
    `);
    const calls = nodes.filter(ast.is.IsCallExpression);
    assert.equal(calls.length, 2);
    const selected = calls.map(site => {
        const call = invocation(view, site);
        assert.equal(call.optional, true);
        assert.equal(written(call.receiver), "source");
        assert.equal(written(call.callee), "source?.read");
        assert.ok(call === invocation(view, site));
        return written(call.declaration);
    });
    const [first] = calls;
    if (!first) assert.fail("No optional application");
    const crossed = accepted(project("function other() {} other();"));
    assert.throws(() => crossed.read(first), /exact syntax node/);
    assert.deepEqual(selected, ["read(value:number):number;", "read(value:string):string;"]);
});

test("an omitted argument, explicit undefined and one spread binding two formals stay distinct", () => {
    const { ast, view, nodes, written } = inspect(`
        function take<Value>(value:Value, name="x"){return value;}
        take(1);
        take(1,undefined);
        take(...([1,"s"] as const));
    `);
    const mappings = nodes.filter(ast.is.IsCallExpression).map(call => {
        const selection = invocation(view, call);
        assert.equal(selection.parameters.length, 2);
        return {
            written: selection.arguments.map(written),
            bindings: selection.bindings.map(binding => [
                binding.parameter, binding.kind,
                "argument" in binding ? selection.arguments.indexOf(binding.argument) : undefined,
                binding.kind === "element" ? binding.offset : undefined,
            ]),
        };
    });
    assert.deepEqual(mappings, [
        { written: ["1"], bindings: [[0, "argument", 0, undefined], [1, "omitted", undefined, undefined]] },
        { written: ["1", "undefined"], bindings: [[0, "argument", 0, undefined], [1, "argument", 1, undefined]] },
        { written: ['...([1,"s"] as const)'], bindings: [[0, "element", 0, 0], [1, "element", 0, 1]] },
    ]);
});

test("property and element accesses select independent read and write declarations", () => {
    const { ast, view, nodes, written } = inspect(`
        interface Pair { get value():number; set value(v:number|string); }
        declare const pair:Pair;
        const read=pair.value; pair.value="x"; pair["value"]+=1;
    `);
    const accesses = nodes.filter(node =>
        ast.is.IsPropertyAccessExpression(node) || ast.is.IsElementAccessExpression(node));
    const selected = accesses.map(access => {
        const result = view.read(access)?.operation;
        if (result?.kind !== "member") assert.fail("Missing member");
        const mode = result.action;
        const read = "read" in mode ? mode.read : undefined;
        const write = "write" in mode ? mode.write : undefined;
        if (read && read.kind !== "accessor") assert.fail("Expected getter");
        if (write && write.kind !== "accessor") assert.fail("Expected setter");
        return [mode.kind, written(read?.declaration), written(write?.declaration)];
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
    const source = `
        declare function next(): string | undefined;
        type Source = typeof next;
        const actual = next()! satisfies string;
        if (typeof actual !== "string") throw actual;
    `;
    assert.deepEqual(rejected(project(source)).map(issue => issue.code), [1360]);
    const { ast, nodes, view, written } = inspect(source.replace("satisfies string", "satisfies string | undefined"));
    const usage = nodes.find(ast.is.IsNonNullExpression);
    const expression = usage && view.read(usage)?.operation;
    if (expression?.kind !== "assertion") assert.fail("No non-null assertion");
    assert.equal(expression.form, "non-null");
    assert.equal(written(expression.operand), "next()");
    assert.ok(invocation(view, expression.operand));
    const sites = (matches: (node: Node) => boolean) => nodes.filter(matches).map(written);
    assert.deepEqual(sites(ast.is.IsCallExpression), ["next()"]);
    assert.deepEqual(sites(ast.is.IsNonNullExpression), ["next()!"]);
    assert.deepEqual(sites(ast.is.IsSatisfiesExpression), ["next()! satisfies string | undefined"]);
    assert.deepEqual(sites(ast.is.IsTypeQueryNode), ["typeof next"]);
    assert.deepEqual(sites(ast.is.IsTypeOfExpression), ["typeof actual"]);
    assert.deepEqual(sites(ast.is.IsThrowStatement), ["throw actual;"]);
});
