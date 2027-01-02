import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { projectOf, readCases } from "../../../cases/read.mjs";
import { checked, selection } from "../readings.mjs";

function statement(api, body, index) {
    const root = api.textStatement(body, body.root).kind.value;
    return api.textStatement(body, root.children[index]);
}

function immediateStore(api, body, index) {
    const row = statement(api, body, index);
    assert.equal(api.variantStatement(row.kind), "Store");
    const store = row.kind.value;
    assert.equal(store.value.save, null);
    const at = row.events.find(event => event.point.phase === store.replace.phase);
    const key = at.outcomes.value.replacement;
    for (const projection of [api.textCleanup, api.textFullCleanup]) {
        const install = projection(body).entries[key.position].install;
        assert.deepEqual(install.at, store.install);
        assert.equal(install.source, null);
    }
}

function result(api, body) {
    const returned = statement(api, body, 0).kind.value.value;
    return api.textExpression(body, returned.expression).kind;
}

function choiceAfterRead(api) {
    for (const [operator, form] of [
        ["===", "Compare"],
        ["+", "Interpolate"],
    ]) {
        for (const change of [false, true]) {
            const right = change ? "replace(x)" : '"a"';
            const source = `
                type Info = { name: string };
                function replace(x: mut<Info>): string { x.name = "new"; return x.name; }
                export function run(x: ${change ? "mut<Info>" : "Info"}, flag: boolean): ${operator === "+" ? "string" : "boolean"} {
                    return x.name ${operator} (flag ? ${right} : "b");
                }
            `;
            const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
            const expression = body.rows.expressions.find(row => api.variantExpression(row.kind) === form).kind.value;
            const operand = form === "Compare" ? expression.left : expression.parts[0];
            assert.equal(api.variantAccess(operand.access), change ? "CopyValue" : "Lend", source);
            assert.equal(operand.save !== null, change, source);
        }
    }
}

// The second work can fail. Saving that nested base must not put it
// ahead of the first shape, even when the outer right result stays inline.
function nestedObservation(api) {
    const header = `
        class Kinds {
            n: int32;
            constructor(n: int32) { this.n = n; }
            word(): string { return "tail"; }
            shape(index: int32): int32 {
                if (index === 1) { throw new Error("first shape"); }
                return this.n;
            }
        }
        type Work = { kinds: Kinds, values: int32[] };
        class Formation {
            data: Work;
            constructor(n: int32) { this.data = { kinds: new Kinds(n), values: [n] }; }
            work(index: int32): borrow<Work, this> {
                if (index === 2) { throw new Error("second work"); }
                return this.data;
            }
        }
        function earlier(n: int32): int32 {
            if (n === 1) { throw new Error("first value"); }
            return n;
        }
        function pair(a: int32, b: int32): int32 { return a + b; }
    `;
    const right = "f.work(j).kinds.shape(j)";
    for (const [kind, type, text] of [
        ["Compare", "boolean", `f.work(i).kinds.shape(i) !== ${right}`],
        ["Scalar", "int32", `earlier(i) + ${right}`],
        ["Call", "int32", `pair(earlier(i), ${right})`],
        // The list is unchanged. Both a selector call and a bare bounds
        // check must nevertheless finish before the next receiver.
        ["Call", "int32", `pair(f.work(i).values[uint32(earlier(i))], ${right})`],
        ["Call", "int32", `pair(f.data.values[uint32(i)], ${right})`],
    ]) {
        const source =
            header +
            `
            export function run(f: Formation, i: int32, j: int32): ${type} {
                return ${text};
            }
        `;
        const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
        const parent = result(api, body);
        assert.equal(api.variantExpression(parent), kind, text);
        const [first, second] = kind === "Call" ? parent.value.inputs : [parent.value.left, parent.value.right];
        const receiver = api.textExpression(body, second.expression).kind.value.receiver;
        const base = api.textExpression(body, receiver.expression).kind.value.base;
        assert.ok(base.save, text);
        assert.ok(first.save, text);
        assert.equal(first.sourceUnchanged, false, text);
        assert.notDeepEqual(first.observe, first.handoff, text);
        const left = api.textExpression(body, first.expression);
        if (api.variantExpression(left.kind) === "Projection") {
            const part = left.kind.value.part;
            assert.equal(api.variantPart(part), "Element");
            const { selector, bounds } = part.value;
            // The selector and failing check belong to the first input.
            // Its saved observation precedes the second input's receiver
            // save. Both handoffs still belong to the final pair call.
            assert.equal(kind, "Call");
            assert.deepEqual(bounds.node.value, first.expression);
            assert.ok(left.events[bounds.phase].reachable);
            assert.deepEqual(first.observe.node.value, first.expression);
            assert.ok(bounds.phase < first.observe.phase);
            assert.notDeepEqual(first.save, base.save);
            const later = api.textExpression(body, base.expression);
            assert.equal(api.variantExpression(later.kind), "Call");
            assert.deepEqual(base.observe.node.value, base.expression);
            assert.ok(later.kind.value.invoke.phase < base.observe.phase);
            assert.deepEqual(first.handoff, parent.value.handoff);
            assert.deepEqual(second.handoff, parent.value.handoff);
            assert.ok(parent.value.handoff.phase < parent.value.invoke.phase);
            const index = api.textExpression(body, selector.expression);
            assert.equal(api.variantExpression(index.kind), "Cast");
            const source = api.textExpression(body, index.kind.value.value.expression);
            assert.equal(api.variantExpression(source.kind), text.includes("earlier") ? "Call" : "Read");
        }
        if (kind !== "Call") {
            assert.equal(second.save, null, text);
        }
    }
    // A coalesced value is installed on either branch. Neither write
    // alone names the completed expression. Both must supply its save.
    const joined =
        header +
        `
        function letter(i: int32): string | null {
            if (i === 0) { throw new Error("letter"); }
            return i === 1 ? "x" : null;
        }
        export function run(f: Formation, i: int32, j: int32): string {
            return (letter(i) ?? "") + f.work(j).kinds.word();
        }
    `;
    const textBody = api.textBody(selection(api, { library: true, source: joined }, "run"), "run", null);
    const text = result(api, textBody);
    assert.equal(api.variantExpression(text), "Interpolate");
    const [head, tail] = text.value.parts;
    const choice = api.textExpression(textBody, head.expression).kind;
    assert.equal(api.variantExpression(choice), "Coalesce");
    assert.ok(head.save);
    assert.deepEqual(head.observe.node.value, head.expression);
    assert.notDeepEqual(head.observe, head.handoff);
    const receiver = api.textExpression(textBody, tail.expression).kind.value.receiver;
    const nested = api.textExpression(textBody, receiver.expression).kind.value.base;
    assert.ok(nested.save);
    assert.notDeepEqual(nested.save, head.save);
    // When both inner results can stay inline, no new save is needed.
    const source =
        header +
        `
        export function run(i: int32, j: int32): boolean {
            return earlier(i) !== earlier(earlier(j));
        }
    `;
    const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
    const comparison = result(api, body).value;
    assert.equal(comparison.left.save, null);
    assert.equal(comparison.right.save, null);
}

export function directOperands(api) {
    nestedObservation(api);
    choiceAfterRead(api);
    const source = `
        class Box {
            n: int32;
            constructor(n: int32) { this.n = n; }
            half(this: Box): int32 { return this.n; }
            sum(this: Box): int32 { return this.half() + this.half(); }
        }
        export function run(x: int32): int32 {
            let total: int32 = 1;
            total = total + x;
            return new Box(total).sum();
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    immediateStore(api, api.textBody(selected, "run", null), 1);
    immediateStore(api, api.textMethod(selected, "constructor", null), 0);
    const fields = `
        function increase(i: int32): int32 { return i + 1; }
        class Counter {
            n: int32;
            constructor(n: int32) { this.n = n; }
            update(this: mut<Counter>, i: int32, b: boolean): void {
                this.n = i + 1;
                this.n = increase(i);
                this.n = b ? i : 0;
            }
        }
        export function write(counter: mut<Counter>, i: int32, b: boolean): void {
            counter.n = increase(i);
            counter.update(i, b);
        }
    `;
    const counters = selection(api, { library: true, source: fields }, "write");
    immediateStore(api, api.textBody(counters, "write", null), 0);
    const update = api.textMethod(counters, "update", null);
    for (let i = 0; i < 3; i++) {
        immediateStore(api, update, i);
    }
    const choices = `
        export function choose(a: boolean, b: boolean, c: boolean, value: boolean | null): boolean {
            let saved = a;
            saved = saved || b;
            saved = saved && (b || c);
            saved = a ? b : c;
            saved = value ?? c;
            return saved;
        }
    `;
    const program = selection(api, { library: true, source: choices }, "choose");
    const choose = api.textBody(program, "choose", null);
    for (let i = 1; i <= 4; i++) {
        immediateStore(api, choose, i);
    }
    const body = api.textMethod(selected, "sum", null);
    const sum = result(api, body);
    assert.equal(api.variantExpression(sum), "Scalar");
    const { left, right, compute } = sum.value;
    assert.notDeepEqual(left.expression, right.expression);
    for (const operand of [left, right]) {
        const call = api.textExpression(body, operand.expression);
        assert.equal(api.variantExpression(call.kind), "Call");
        assert.equal(operand.save, null);
        assert.deepEqual(operand.handoff, compute);
    }
}

export async function orderedText(api) {
    const cases = await readCases(["text/templates"]);
    const { content } = cases.find(row => row.name.endsWith(":saved-sibling"));
    for (const name of ["run", "nested", "joined", "lentBeforeSave"]) {
        const body = api.textBody(selection(api, content, name), name, null);
        const row = body.rows.expressions.find(item => api.variantExpression(item.kind) === "Interpolate");
        const parts = row.kind.value.parts;
        const effects = parts.filter(part =>
            ["Call", "Scalar"].includes(api.variantExpression(body.rows.expressions[part.expression.position].kind)),
        );
        assert.equal(effects.length, 2, name);
        assert.ok(effects[0].save, name);
        assert.equal(effects[1].save, null, name);
        if (name === "run" || name === "lentBeforeSave") {
            assert.deepEqual(
                parts.map(part => part.save !== null),
                [true, true, true, false],
            );
        }
    }
}

// Keep the earlier computation and the later saved read. Give the temporary
// for the integer computation the incompatible type of the enclosing text.
export function missingObservation(api) {
    const text = "`start:${bump(n) + 10}:${n}:${bump(n)}:end`";
    const source = `
        function bump(n: mut<int32>): int32 {
            n += 1;
            return n;
        }
        export function run(): string {
            let n: int32 = 1;
            return ${text};
        }
    `;
    const assembly = checked(api, { library: true, source });
    const body = api.textBody(api.textSelection(assembly, "run"), "run", null);
    const row = body.rows.expressions.find(item => api.variantExpression(item.kind) === "Interpolate");
    const parts = row.kind.value.parts;
    assert.ok(parts[1].save && parts[3].save);
    const binding = api.entryStructure(assembly).bindings[parts[1].save.position];
    const slots = api.entryCode(assembly).body.rows.slots.rows;
    const temporary = slots[binding.slot.position];
    const result = slots.find(slot => slot.role.value.label === "result");
    assert.equal(temporary.role.value.label, "temporary");
    assert.notEqual(temporary.type.position, result.type.position);
    temporary.type = result.type;
    const issue = api.publicationIssue(assembly);
    assert.equal(issue?.reason, "Missing result storage before a saved operand");
    assert.equal(source.slice(issue.site.start, issue.site.end), text);
}

export async function earlierOperand(api) {
    const cases = await readCases(["functions/arguments/operand-order"]);
    const shapes = {
        addition: "Scalar",
        comparison: "Compare",
        text: "Interpolate",
        call: "Call",
        record: "Construct",
        array: "Construct",
    };
    const checked = new Set();
    for (const { name, content } of cases) {
        const [place, operation] = name.split(":")[1].split("-");
        const selected = selection(api, content, "run");
        const loan = place === "loan";
        const body = api.textBody(selected, loan ? "observe" : "run", null);
        const parent = statement(api, body, loan ? 0 : 1).kind.value;
        const child = shapes[operation] === "Construct" ? parent.initial : parent.value;
        const row = api.textExpression(body, child.expression).kind;
        assert.equal(api.variantExpression(row), shapes[operation], name);
        const value = row.value;
        const first =
            operation === "call"
                ? value.inputs[0]
                : operation === "text"
                  ? value.parts[0]
                  : shapes[operation] === "Construct"
                    ? value.parts[0].value.value
                    : value.left;
        assert.equal(api.variantAccess(first.access), "CopyValue", name);
        assert.ok(first.save, name);
        assert.notDeepEqual(first.save, api.textExpression(body, first.expression).place.root.value, name);
        assert.notDeepEqual(first.observe, first.handoff, name);
        checked.add(place + "-" + operation);
    }
    for (const place of ["local", "field", "element", "loan"]) {
        for (const operation of Object.keys(shapes)) {
            assert.ok(checked.has(place + "-" + operation));
        }
    }
}

export function lentOperand(api) {
    for (const input of ["Path", "owned<Path>"]) {
        const source = `
            class Path {
                n: int32;
                constructor(n: int32) { this.n = n; }
                copy(this: Path): Path { return new Path(this.n); }
            }
            function open(path: ${input}): int32 { return path.n; }
            export function run(path: Path): int32 { return open(path.copy()); }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const call = result(api, body);
        assert.equal(api.variantExpression(call), "Call");
        const [arg] = call.value.inputs;
        assert.equal(arg.save, null, input);
        if (input === "Path") {
            assert.equal(api.variantAccess(arg.access), "Lend");
            assert.ok(arg.wholeBacking && arg.activation && arg.support.length === 1);
        }
    }
}

export function immediateReads(api) {
    const generator = projectOf({
        library: true,
        ambient: { app: ["lang:all"] },
        source: `
        function* each(n: int32): Sequence<int32> { yield n; }
        export function sequence(n: int32): int32 {
            for (const item of each(n + 1)) return item;
            return 0;
        }
        `,
    });
    // No loan reaches publication for a generator. Its activation outlives the call.
    assert.deepEqual(
        api.checkSource(build(api, generator)).diagnostics.map(row => row.code),
        ["SUSPEND01"],
    );

    const source = `
        class Path {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        function copied(x: int32): int32 { return x; }
        function other(x: int32, y: int32): borrow<int32, y> { return y; }
        class Box {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        export function returned(n: int32): int32 { return copied(n + 1); }
        export function independent(n: int32): int32 { return other(n + 1, n); }
        export function stored(n: int32): Box { return new Box(n + 1); }
        function positive(x: int32): boolean { return x > 0; }
        function invert(x: boolean): boolean { return !x; }
        function letter(): char { return char("y"); }
        function yes(x: char): boolean { return x === char("y"); }
        function addPath(x: int32, path: Path): boolean { return x > path.n; }
        class Guard {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop close(this: mut<Guard>): void { this.n = 0; }
        }
        function guard(x: int32, item: Guard): boolean { return x > item.n; }
        export function ended(n: int32): boolean { return guard(n + 1, new Guard(n)); }
        async function taskInput(n: int32): Task<boolean> { return n > 0; }
        export async function delayed(n: int32): Task<boolean> { return await taskInput(n + 1); }
        export function closure(n: int32, fn: (item: int32) => boolean): boolean { return fn(n + 1); }
        function size(x: string): boolean { return x === "xx"; }
        function pin(x: int32): borrow<int32, x> { return x; }
        export function number(n: int32): boolean { return positive(n + 1); }
        export function flag(n: int32): boolean { return invert(n > 0); }
        export function character(): boolean { return yes(letter()); }
        export function immediatePair(n: int32): boolean { return addPath(n + 1, new Path(n)); }
        export function text(x: string): boolean { return size(x + "x"); }
        export function retained(n: int32): int32 { return pin(n + 1); }
    `;
    for (const name of [
        "number",
        "flag",
        "character",
        "immediatePair",
        "ended",
        "delayed",
        "closure",
        "text",
        "retained",
        "returned",
        "independent",
        "stored",
    ]) {
        const selected = selection(api, { library: true, source }, name);
        const body = api.textBody(selected, name, null);
        const call = body.rows.expressions.find(
            row =>
                ["Call", "Construct"].includes(api.variantExpression(row.kind)) && row.kind.value.inputs.length !== 0,
        );
        const [use, later] = call.kind.value.inputs;
        assert.equal(api.variantAccess(use.access), "Lend", name);
        assert.ok(use.wholeBacking && use.activation && use.support.length === 1, name);
        if (["ended", "delayed", "closure", "retained"].includes(name)) {
            assert.deepEqual(use.save, use.wholeBacking.root.value, name);
            if (name === "ended") {
                assert.deepEqual(later.save, later.wholeBacking.root.value, "the guard has its own end");
            }
        } else {
            assert.equal(api.textExpression(body, use.expression).place, null, name);
            assert.equal(use.convert, null, name);
            assert.equal(use.separated, null, name);
            assert.equal(use.save, null, name);
            if (name === "immediatePair") {
                assert.equal(later.save, null);
                assert.ok(later.wholeBacking && later.activation);
            }
        }
    }
}

function directLoans(api) {
    const source = `
        class Row {
            value: int32;
            constructor(n: int32) { this.value = n; }
            get(i: int32): int32 { return i + this.value; }
        }
        class Table {
            row: Row;
            constructor(n: int32) { this.row = new Row(n); }
        }
        function read(row: Row, i: int32): int32 { return row.get(i); }
        export function receiver(t: Table, i: int32): int32 { return t.row.get(t.row.get(i)); }
        export function argument(t: Table, i: int32): int32 { return read(t.row, i - 1); }
        export function indexed(rows: Row[], i: uint32, n: int32): int32 { return read(rows[i], n - 1); }
        export function temporary(n: int32): int32 { return read(new Row(n), n - 1); }
    `;
    const assembly = checked(api, { library: true, source });
    for (const name of ["receiver", "argument", "indexed", "temporary"]) {
        const body = api.textBody(api.textSelection(assembly, name), name, null);
        const call = result(api, body).value;
        const loan = name === "receiver" ? call.receiver : call.inputs[0];
        assert.equal(api.variantAccess(loan.access), "Lend", name);
        assert.ok(loan.support.length, name);
        if (name === "indexed") {
            assert.ok(loan.save, name);
        } else {
            assert.equal(loan.save, null, name);
        }
    }
}

export function strictArguments(api) {
    directLoans(api);
    const indices = Array.from({ length: 32 }, (_, i) => i);
    const parameters = indices.map(i => "value" + i + ": owned<int32>").join(", ");
    const argumentsInOrder = indices.map(i => "piece(" + i + ")").join(", ");
    const source = `
        function piece(x: owned<int32>): int32 { return x; }
        function combine(${parameters}): int32 { return value0; }
        export function run(): int32 { return combine(${argumentsInOrder}); }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const { inputs } = result(api, body).value;
    assert.equal(inputs.length, indices.length);
    for (const i of indices) {
        const use = inputs[i];
        assert.equal(api.variantExpression(api.textExpression(body, use.expression).kind), "Call");
        assert.equal(use.save, null, "piece " + i);
    }
}

export function preservedOperand(api) {
    const source = `import { started } from "./boundary";
        function* pending(): Sequence<int32> { yield 1; }
        function next(fail: boolean): int32 {
            if (fail) { throw new Error("next"); }
            return 1;
        }
        function consume(value: owned<Sequence<int32>>, n: owned<int32>): int32 { return n; }
        export function run(fail: boolean): int32 { return consume(started(pending()), next(fail)); }
    `;
    const selected = selection(api, { library: true, boundary: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const [owner, other] = result(api, body).value.inputs;
    assert.equal(api.textExpression(body, other.expression).kind.value.target.fails, true);
    assert.ok(owner.save, "failure of the next argument must end the first");
}

export async function separatedFields(api) {
    const cases = await readCases(["loans/access/changed-fields", "ownership/transfers/backing"]);
    const wanted = new Map([
        ["tag-after-arms", [1]],
        ["tag-after-loop", [1]],
        ["rule-40a-l14", [0]],
        ["keyed-view-written-key-names-list", [1, 2]],
        ["keyed-view-out-of-order-fields", [1, 2]],
    ]);
    for (const { name, content } of cases) {
        const id = name.split(":")[1];
        if (!wanted.has(id)) {
            continue;
        }
        const body = api.textBody(selection(api, content, "run"), "run", null);
        const sequence = api.textStatement(body, body.root).kind.value;
        const result = api.textStatement(body, sequence.children.at(-1)).kind.value.value;
        const kind = api.textExpression(body, result.expression).kind;
        const uses = id.startsWith("tag-")
            ? [kind.value.left]
            : id.startsWith("keyed-")
              ? [kind.value.parts[6], kind.value.parts[8]]
              : [result];
        const fields = wanted.get(id);
        assert.equal(uses.length, fields.length, name);
        for (const [n, child] of uses.entries()) {
            const cut = child.separated;
            assert.ok(cut, name);
            assert.equal(cut.index, n, name);
            assert.deepEqual(cut.point, uses[0].separated.point, name);
            const node = cut.point.node;
            const row =
                api.variantOccurrence(node) === "StatementRef"
                    ? api.textStatement(body, node.value)
                    : api.textExpression(body, node.value);
            const event = row.events[cut.point.phase];
            assert.deepEqual(event.point, cut.point, name);
            assert.ok(event.reachable, name);
            assert.equal(event.separations.length, fields.length, name);
            const path = event.separations[cut.index];
            assert.equal(path.path.length, 1, name);
            assert.equal(api.variantComponent(path.path[0]), "FieldPath", name);
            assert.equal(path.path[0].value.index, fields[n], name);
            assert.notDeepEqual(child.observe, cut.point, name);
        }
        wanted.delete(id);
    }
    assert.equal(wanted.size, 0);
}

// A target can require a physical end even when no method of the
// holder is called at scope exit. The guard remains on the release.
export function separatedEnds(api) {
    const rows = (bodyText, inspect = null) => {
        const source = `
            class Holder {
                slot: mut<int32>;
                tag: int32;
                data: int32[];
                other: int32[];
                constructor(slot: mut<int32>) {
                    this.slot = slot;
                    this.tag = 12;
                    this.data = [4, 5];
                    this.other = [6];
                }
                follow(this: mut<Holder>, flag: boolean): boolean {
                    if (this.slot < 0) throw new Error("before branch");
                    return flag;
                }
                bump(this: mut<Holder>): void { this.slot += 1; }
            }
            function consume(h: owned<Holder>): void {}
            export function run(skip: boolean): int32 {
                let value: int32 = 1;
                let alternate: int32 = 7;
                let holder = new Holder(value);
                holder.bump();
                ${bodyText}
            }
        `;
        const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
        inspect?.(body);
        return [...body.rows.statements, ...body.rows.expressions]
            .flatMap(row => row.events)
            .filter(event => event.separations.length !== 0);
    };
    for (const code of [
        "return value;",
        "if (skip) consume(move(holder)); return value;",
        "if (skip) return 1; return value;",
        "if (skip) { value += 1; } else { value += 2; } return value;",
    ]) {
        const events = rows(code);
        assert.equal(events.length, 1, code);
        assert.equal(events[0].releaseFrom, 0, code);
        assert.deepEqual(
            events[0].separations.map(p => p.path[0].value.index),
            [2, 3],
            code,
        );
    }
    for (const branch of ["skip", "!skip", "holder.follow(skip)"]) {
        const joined = rows(`
            let seen: int32 = 0;
            if (${branch}) {
                value += 1;
                seen = holder.data[0];
            }
            return seen;
        `);
        assert.equal(joined.length, 1, branch);
        assert.equal(joined[0].releaseFrom, 1);
        assert.deepEqual(
            joined[0].separations.map(p => p.path[0].value.index),
            [2, 3],
        );
    }
    // A proof loan protects the destination, but writers enter its
    // old-value observation. The separation and the read name that point.
    for (const result of ["value", "holder.tag"]) {
        const take = result === "value" ? "if (skip) consume(move(holder));" : "";
        const [event] = rows(`${take} value += 1; return ${result};`, body => {
            const update = body.rows.statements.find(row => api.variantStatement(row.kind) === "Update");
            const old = update.kind.value.old;
            const cut = update.events[old.phase];
            assert.deepEqual(cut.point, old);
            assert.equal(cut.separations.length, result === "value" ? 2 : 3);
            if (result !== "value") {
                const sequence = api.textStatement(body, body.root).kind.value;
                const use = api.textStatement(body, sequence.children.at(-1)).kind.value.value;
                assert.deepEqual(use.separated.point, old);
                assert.equal(use.separated.index, 0);
            }
        });
        assert.equal(event.releaseFrom, result === "value" ? 0 : 1);
    }
    for (const refill of ["", "if (value < 7) holder = new Holder(alternate);"]) {
        const events = rows(`
            let seen: int32 = 0;
            if (skip) {
                consume(move(holder));
                ${refill}
            } else if (alternate === 1) {
                value += 1;
                seen = holder.data[0];
            } else {
                value += 2;
                seen = holder.other[0];
            }
            value += 1;
            return seen;
        `);
        assert.equal(events.length, 1, refill);
        assert.equal(events[0].releaseFrom, 2);
        assert.deepEqual(
            events[0].separations.map(p => p.path[0].value.index),
            [2, 3],
        );
    }
    const replaced = rows(`
        value += 1;
        let second: int32 = 7;
        holder = new Holder(second);
        holder.bump();
        return second;
    `);
    assert.equal(replaced.length, 2);
    for (const event of replaced) {
        assert.equal(event.releaseFrom, 0);
        assert.deepEqual(
            event.separations.map(p => p.path[0].value.index),
            [2, 3],
        );
    }
    const [mixed] = rows("value += 1; return holder.tag + value;");
    assert.equal(mixed.releaseFrom, 1);
    assert.deepEqual(
        mixed.separations.map(p => p.path[0].value.index),
        [1, 2, 3],
    );
    assert.deepEqual(rows("consume(move(holder)); return value;"), []);
}

export async function nestedFieldLoans(api) {
    const cases = await readCases(["ownership/activation/hook-receivers"]);
    const { content } = cases.find(row => row.name.endsWith(":drop-hook-field-mutation-observable"));
    const assembly = checked(api, content);
    const selected = api.textSelection(assembly, "run");
    assert.equal(api.mutablePart(assembly, selected, "W", 0), "H");
    assert.equal(api.mutablePart(assembly, selected, "H", 1), "Out");
    assert.equal(api.mutablePart(assembly, selected, "H", 0), null);
}

export function foldedDecision(api) {
    const source = `
        import { Plain } from "lang:capabilities";
        import { comptime } from "lang:comptime";
        function kind<T extends Plain>(): uint8 {
            return comptime(is<T>(uint8(0))) ? 1 : 0;
        }
        export function read(): uint8 { return kind<uint8>() + kind<uint16>(); }
    `;
    const assembly = checked(api, { library: true, source });
    assert.equal(api.publicationIssue(assembly), null);
    const literals = [];
    for (let i = 0; i < api.checkedInstances(assembly); i++) {
        const tree = api.instanceStructure(assembly, i);
        for (const row of tree.expressions) {
            const value = row.kind.value;
            if (value?.constant && value.install) {
                assert.equal(api.phaseName(row.site.phases[value.install.phase]), "Install");
                literals.push(value);
            }
        }
    }
    assert.equal(literals.length, 2);
    const [first, other] = literals;
    assert.notDeepEqual(first.constant, other.constant);
    const saved = first.install.phase;
    first.install.phase = saved + 1;
    assert.ok(api.publicationIssue(assembly), "a different installation point");
    first.install.phase = saved;
    const original = first.constant;
    first.constant = other.constant;
    assert.ok(api.publicationIssue(assembly), "a different folded boolean");
    first.constant = original;
    assert.equal(api.publicationIssue(assembly), null);
}

export function computedInputs(api) {
    const assembly = checked(api, {
        library: true,
        source: `
            import { comptime } from "lang:comptime";
            function smaller(a: uint32, b: uint32): boolean { return a < b; }
            function decide<A extends comptime<uint32>, B extends comptime<uint32>>(): uint8 {
                return comptime(smaller(A, B)) ? 1 : 0;
            }
            function via<N extends comptime<uint32>, M extends comptime<uint32>>(): uint8 {
                return decide<N,M>() + decide<M,N>() + decide<N,N>() + decide<N,3>() + decide<N,M>();
            }
            export function run(): uint8 { return via<1,2>() + via<4,1>(); }
        `,
    });
    const selected = api.textSelection(assembly, "run");
    const tuples = name => {
        const body = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device))
            .find(row => row.definition.name === name);
        const inputs = api.forwardedEvaluations(assembly, selected, body.number);
        const pairs = [];
        for (let i = 0; i < inputs.length; i += 2) {
            pairs.push(inputs.slice(i, i + 2).join(","));
        }
        return pairs.sort();
    };
    assert.deepEqual(tuples("decide"), ["1,2"]);
    assert.deepEqual(tuples("via"), ["1,1", "1,2", "1,3", "2,1"]);
    assert.deepEqual(tuples("run"), []);

    for (const [parameters, expression, arguments_] of [
        ["T extends Plain, U extends Plain", "is<T>(uint8(0))", ["uint8, int32", "uint16, uint8", "uint8, uint16"]],
        ["N extends comptime<int32>, U extends Plain", "N === 0", ["0, int32", "3, uint8", "0, uint16"]],
        ["N extends comptime<uint32>, U extends Plain", "twice(N) === 1", ["0, int32", "3, uint8", "0, uint16"]],
    ]) {
        const source = `
            import { Plain } from "lang:capabilities";
            import { comptime } from "lang:comptime";
            function twice(n: uint32): uint32 { return n * 2 + 1; }
            function decide<${parameters}>(): uint8 {
                const known = comptime(${expression});
                if (known) return 1;
                return known ? 2 : 0;
            }
            export function run(): uint8 { return ${arguments_.map(a => `decide<${a}>()`).join(" + ")}; }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const bodies = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device))
            .filter(body => body.definition.name === "decide");
        assert.equal(bodies.length, 3);
        const read = () => api.evaluatedBooleans(assembly, selected, bodies[0].number);
        const [arity, ...rows] = read();
        assert.equal(arity, 1, "the unused parameter is not a dependency");
        assert.deepEqual(rows.slice().sort(), [0, 1, 1], "both reads use one evaluation");
        const members = bodies.slice().sort((a, b) => a.number - b.number);
        const trueAt = rows.indexOf(1);
        const falseAt = rows.indexOf(0);
        const folded = body =>
            body.rows.expressions.find(row => row.kind.value?.constant && row.kind.value.install).kind.value;
        const same = folded(members[trueAt]);
        const saved = same.constant;
        try {
            same.constant = folded(members[falseAt]).constant;
            assert.throws(read, /conflicting values for equal arguments/);
        } finally {
            same.constant = saved;
        }
    }
}

export function sharedAlternatives(api) {
    const types = `
        type Score = { score: int32 };
        type Player = { first: boolean; score: int32 };
        function points<T>(x: T): int32 { if (has<Score>(x)) return x.score; return 0; }
    `;
    for (const [type, count] of [
        ["int32", 0],
        ["Score | null", 1],
        ["Score | Player | null", 2],
    ]) {
        const source = types + `export function read(x: ${type}): int32 { return points<${type}>(x); }`;
        const selected = selection(api, { library: true, source }, "read");
        const body = api.textBody(selected, "points", null);
        const fields = body.rows.expressions.filter(
            row =>
                row.reachable &&
                api.variantExpression(row.kind) === "Projection" &&
                row.kind.value.part.value.name === "score",
        );
        assert.equal(fields.length, count === 0 ? 0 : 1, type);
        if (count === 0) {
            continue;
        }
        const field = fields[0];
        const part = field.kind.value.part.value;
        assert.equal(part.members.length, count, type);
        assert.ok(
            part.members.every(member => member.field !== null),
            type,
        );
        assert.deepEqual(part, field.place.path.at(-1).value, type);
    }
}
