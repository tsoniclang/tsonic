import assert from "node:assert/strict";
import { test } from "node:test";
import type { CheckedSource } from "@tsonic/host";
import type { Node } from "@tsoniclang/tsts";
import { accepted, descendants, entry, environment, project, rejected } from "./project.ts";

function inspect(program: CheckedSource) {
    const root = program.getSourceFile(entry);
    if (!root) assert.fail("Missing the checked entry");
    const file = program.getSourceFileQueries(root);
    const { ast } = file;
    const nodes = descendants(ast, root);
    const source = ast.getSourceText(root);
    function spelling(node: Node) {
        const range = ast.authoredRange(node);
        if (range.kind !== "authored") assert.fail("Unbound source range");
        return source.slice(range.start, range.end);
    }
    function find(text: string, index = 0) {
        const site = nodes.filter(node => spelling(node) === text)[index];
        if (!site) assert.fail("Missing syntax: " + text);
        return site;
    }
    function read(text: string, index = 0) {
        const site = find(text, index);
        const answer = file.read(site);
        if (!answer) assert.fail("No answer for " + text);
        assert.ok(answer.node === site && answer === program.read(site));
        return answer.operation;
    }
    return { program, file, spelling, find, read };
}

function relay(reverse: boolean) {
    const signatures = [
        'declare function pick(amount: number): "floating";',
        'declare function pick(amount: word): "integral";',
    ];
    const written = signatures[1];
    if (!written) assert.fail("Missing native signature");
    if (reverse) signatures.reverse();
    const source = `
        import { word } from "./counts";
        function identity<T>(input: T): T { return input; }
        function forward<T>(value: T): T { return identity(value); }
        ${signatures.join("\n")}
        const initial = word(4_2);
        export const tag = pick(identity(initial));
        export const plus = initial + 1;
        export const real = forward(7);
        export const whole = forward(word(7));
    `;
    const input = project(source);
    input.files.set("/src/counts.ts", 'export { int32 as word } from "@tsonic/types";');
    const configFileName = "/src/config.json";
    input.files.set(configFileName, JSON.stringify({ files: ["main.ts"] }));
    const checked = accepted(reverse
        ? { ...environment, mode: "config", configFileName, files: input.files }
        : input);
    const { read, find, file, spelling } = inspect(checked);
    const pick = read("pick(identity(initial))");
    if (pick.kind !== "invocation") assert.fail("Not an invocation");
    assert.equal(spelling(pick.call.declaration), written);
    const plus = read("initial + 1");
    if (plus.kind !== "binary") assert.fail("Not an addition");
    assert.equal(plus.domain, "int32");
    const operand = checked.read(plus.right);
    assert.ok(operand && checked.domain(operand.type) === "int32");
    const inner = find("identity(value)");
    const contexts = [...file.contexts(inner)];
    assert.equal(contexts.length, 3);
    const definition = contexts.find(context => context.kind === "definition");
    if (!definition) assert.fail("Missing generic body");
    const expected = new Map<typeof definition, string | undefined>([[definition, undefined]]);
    for (const [site, domain] of [["forward(7)", "float64"], ["forward(word(7))", "int32"]] as const) {
        const operation = read(site);
        if (operation.kind !== "invocation" || !operation.call.body) assert.fail("Missing checked application");
        expected.set(operation.call.body, domain);
    }
    assert.equal(expected.size, 3);
    for (const context of reverse ? contexts.reverse() : contexts) {
        assert.ok(expected.has(context));
        const answer = file.read(inner, context);
        if (!answer || answer.operation.kind !== "invocation") assert.fail("Missing nested call");
        assert.ok(answer === checked.read(inner, context) && answer.node === inner);
        assert.equal(file.domain(answer.type), expected.get(context));
        if (context === definition) assert.equal(file.typeToString(answer.type), "T");
    }
    assert.throws(() => checked.read(inner, { ...definition }), /exact application/);
    assert.equal(checked.diagnostics.length, 0);
    return { checked, inner, definition };
}

test("native identity precedes inference and overloads, with three answers on one original call", () => {
    const first = relay(false);
    const next = relay(true);
    assert.throws(() => first.checked.read(first.inner, next.definition), /exact application/);
    assert.throws(() => next.checked.read(first.inner), /exact syntax node/);
    const other = project('import { int32 } from "./peer"; export const result: number = int32(5);');
    other.files.set("/src/peer.ts", "export function int32(input: number) { return input; }");
    const plain = inspect(accepted(other));
    const call = plain.read("int32(5)");
    if (call.kind !== "invocation") assert.fail("An ordinary call must not become a conversion");
    assert.equal(plain.program.domain(call.call.result), "float64");
});

test("a recursive write cannot prove the very static choice enabling it", () => {
    function visit(order: string) {
        return project(`
            import { int32 } from "@tsonic/types";
            import { comptime, comptimeif } from "@tsonic/core";
            type Cell = { value: string | int32 };
            export function visit(cell: Cell, again: boolean): void {
                if (typeof cell.value === "string") {
                    ${order}
                    if (comptimeif(comptime<typeof saved extends string ? true : false>())) {
                        cell.value = int32(1);
                    }
                }
            }
        `);
    }
    const save = "const saved = cell.value;";
    const call = "if (again) visit(cell, false);";
    const { read } = inspect(accepted(visit(save + call)));
    const choice = read("comptimeif(comptime<typeof saved extends string ? true : false>())");
    assert.ok(choice.kind === "static-choice" && choice.taken);
    const before = read("cell.value", 1);
    const after = read("cell.value", 2);
    if (before.kind !== "member" || before.action.kind !== "read" || !("declaration" in before.action.read)
        || after.kind !== "member" || after.action.kind !== "write" || !("declaration" in after.action.write)) {
        assert.fail("Missing selected field");
    }
    assert.ok(before.action.read.declaration === after.action.write.declaration);
    assert.ok(rejected(visit(call + save)).some(issue => issue.code === 100012));
});

test("the written borrow reaches the handler only on the path which installed it", () => {
    const forward = "redirect(readwriteref(view), sharedborrow(second))";
    function redirect(body: string, handler: string) {
        return project(`
            import type { Owned, Borrow, Ref } from "@tsonic/types";
            import { move, sharedborrow, readwriteref } from "@tsonic/core";
            interface Resource { readonly name: string; }
            function close(file: Owned<Resource>): void {}
            function inspect(file: Borrow<Resource>): string { return file.name; }
            function redirect(to: Ref<Borrow<Resource>>, from: Borrow<Resource>): void { ${body} }
            export function run(first: Owned<Resource>, second: Owned<Resource>): void {
                let view = sharedborrow(first);
                try { ${forward}; } catch { ${handler} }
            }
        `);
    }
    const write = 'to = from; throw "after";';
    const handler = "inspect(view); close(move(second));";
    const { find, read, program } = inspect(accepted(redirect(write, handler)));
    const forwarded = read(forward);
    const use = read("inspect(view)");
    if (forwarded.kind !== "invocation" || use.kind !== "invocation") assert.fail("Missing invocation");
    const exits = forwarded.call.exits;
    const installed = exits?.failure?.[0];
    assert.ok(exits && !exits.normal && exits.failure?.length === 1 && installed);
    assert.ok(installed.destination === find("view = sharedborrow(first)"));
    assert.equal(installed.change, "definite");
    const origin = find("second: Owned<Resource>");
    assert.ok(installed.access?.origins.length === 1 && installed.access.origins[0] === origin);
    const argument = use.call.arguments[0];
    const slot = argument && program.read(argument)?.operation;
    assert.ok(slot?.kind === "reference" && slot.access?.origins[0] === origin);
    const reversed = "close(move(second)); inspect(view);";
    assert.ok(rejected(redirect(write, reversed)).some(issue => issue.code === 100016));
    accepted(redirect('throw "before";', reversed));
});

test("array access carries the checked domain and preserves the live bounds operation", () => {
    const source = `
        import type { int32, uint32 } from "@tsonic/types";
        export function sample(rows: int32[], at: uint32) {
            const value: int32 = rows[at];
            rows[at] = value;
            return rows[0];
        }
    `;
    const { read } = inspect(accepted(project(source)));
    const actions = [read("rows[at]"), read("rows[at]", 1), read("rows[0]")].map(operation => {
        if (operation.kind !== "index") assert.fail("Expected a checked index");
        assert.equal(operation.domain, "uint32");
        assert.equal(operation.bounds, "live");
        return operation.access;
    });
    assert.deepEqual(actions, ["read", "write", "read"]);
    rejected(project(source.replace("at: uint32", "at: number")));
    assert.ok(rejected(project("const holes = new Array<string>(5);")).some(issue => issue.code === 100009));
});

test("inactive syntax does not choose a body, require a live module or lose the deciding use", () => {
    const dependency = "/src/lib.ts";
    const source = `
        import { comptimeif } from "@tsonic/core";
        import { read } from "./lib";
        if (comptimeif(false)) read();
    `;
    const input = project(source);
    const library = 'import "./main"; export function read() { return value; } export const value = 1;';
    input.files.set(dependency, library);
    for (const rootFiles of [[entry, dependency], [dependency, entry]]) {
        input.files.set(entry, source);
        const { program, file, find } = inspect(accepted({ ...input, rootFiles }));
        const never = find("read()");
        const condition = find("comptimeif(false)");
        const inactive = program.inactiveBecause(never);
        assert.ok(inactive === condition && inactive === file.inactiveBecause(never));
        assert.ok(program.read(never) === undefined);
        assert.equal(program.initialization(file.sourceFile).reads.length, 0);
        assert.deepEqual(program.initialization(file.sourceFile).dependencies.map(link => link.mode),
            ["erased", "erased"]);
        input.files.set(entry, source.replace("false", "true"));
        const failure = rejected({ ...input, rootFiles }).find(issue => issue.code === 100010);
        assert.ok(failure && failure.related.length > 0);
        assert.ok(file.inactiveBecause(never) === condition);
    }
});

test("callable promises are checked even without a caller, including writes through aliases", () => {
    const signature = `
        function flag(input: string): true;
        function flag(input: boolean): false;
        function flag(input: string | boolean): boolean
    `;
    accepted(project(signature + '{return typeof input === "string";}'));
    assert.ok(rejected(project(signature + "{return false;}")).some(issue => issue.code === 100005));
    const visit = "interface General { visit(input: string | boolean): void; } ";
    accepted(project(visit + "class Valid implements General { visit(input: string | boolean): void {} }"));
    assert.ok(rejected(project(visit + "class Wrong implements General { visit(input: string): void {} }"))
        .some(issue => issue.code === 2416));
    const predicate = "function present(input: string|undefined): input is string ";
    accepted(project(predicate + "{return input !== undefined;}"));
    assert.ok(rejected(project(predicate + '{return input !== undefined && input !== "";}'))
        .some(issue => issue.code === 100006));
    const mutation = `
        type Cell = { value: string | boolean };
        function reset(item: Cell){ item.value = false; }
        function read(item: Cell): string {
            const alias = item;
            if (typeof item.value === "string") {
                const before = item.value;
                reset(alias);
                return before;
            }
            return "";
        }
    `;
    accepted(project(mutation));
    assert.ok(rejected(project(mutation.replace("return before;", "return item.value;")))
        .some(issue => issue.code === 2322));
});
