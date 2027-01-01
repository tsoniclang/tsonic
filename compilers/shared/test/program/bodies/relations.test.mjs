import assert from "node:assert/strict";
import { before, test } from "node:test";
import { account } from "./account.mjs";
import { nested } from "./damage.mjs";
import { checkCalls, checkRelations } from "./relations.mjs";
import { compileBodyClient, selection } from "./readings.mjs";

// Small bodies satisfy every relation, and a single wrong field is reported by the relation that owns it.
// The coverage test checks the same relations for every body of the corpus and of the libraries.

let api;
const exact = () => false;
before(async () => {
    api = (await compileBodyClient()).selection;
});

const waiting = `
    class Box {
        count: int32;
        constructor(count: int32) { this.count = count; }
        add(this: mut<Box>): int32 { this.count += 1; return this.count; }
    }
    function pair(x: int32, y: int32): int32 { return x - y; }
    export function run(): int32 {
        let box = new Box(1);
        let total: int32 = 0;
        for (const n of [1, 2, 3]) { total += pair(box.count, box.add()) + n; }
        return total;
    }
`;

function bodyOf(source, name) {
    const text = source.replace("export function main", "export function run");
    return structuredClone(api.textBody(selection(api, { library: true, source: text }, "run"), name, null));
}

for (const [name, source] of [
    ["a method and two loops", account],
    ["a home in a loop", waiting],
]) {
    test(name, () => checkRelations(api, bodyOf(source, "run"), exact));
}

test("a failed second argument", () => {
    const content = { library: true, boundary: true, source: nested };
    checkRelations(api, structuredClone(api.textBody(selection(api, content, "run"), "run", null)), exact);
});

const calls = body =>
    body.rows.expressions.filter(row => api.variantExpression(row.kind) === "Call").map(row => row.kind.value);
const call = body => calls(body).find(kind => kind.inputs.length === 2);

const damage = {
    "a reference belongs to its body": body => {
        call(body).inputs[0].expression.owner = { serial: body.owner.serial + 1 };
    },
    "one parent for each expression": body => {
        call(body).inputs[1] = structuredClone(call(body).inputs[0]);
    },
    "one parent for each statement": body => {
        const { children } = body.rows.statements.map(row => row.kind.value).find(kind => kind.children?.length > 1);
        children.pop();
    },
    "an event is stored at its point": body => {
        body.rows.expressions.find(row => row.events.length > 1).events.reverse();
    },
    "a reachable event has a reachable row": body => {
        body.rows.expressions[call(body).inputs[0].expression.position].reachable = false;
    },
    "a home has the type of its value": body => {
        const { save } = call(body).inputs[0];
        body.bindings[save.position].type = { position: body.bindings[save.position].type.position + 1 };
    },
    "a saved value does not count as unchanged": body => {
        call(body).inputs[0].sourceUnchanged = true;
    },
    "a handoff names an event": body => {
        call(body).inputs[0].handoff.phase = 99;
    },
    "a binding is declared once": body => {
        const { homes, parameters, captures } = body.signature;
        const declared = body.rows.statements.map(row => row.kind.value.binding).find(Boolean);
        assert.equal(homes.length + parameters.length + captures.length, 0);
        parameters.push(structuredClone(declared));
    },
};

for (const [relation, change] of Object.entries(damage)) {
    test(`report: ${relation}`, () => {
        const body = bodyOf(waiting, "run");
        change(body);
        assert.throws(() => checkRelations(api, body, exact), { message: new RegExp("^" + relation) });
    });
}

const rows = (body, kind) => body.rows.statements.filter(row => kind in row.kind.value);

for (const [title, relation, change] of [
    [
        "an event of a statement at an expression with the same number",
        "an event is stored at its point",
        body => {
            const { node } = body.rows.statements.find(row => row.events.length > 0).events[0].point;
            node.tag = body.rows.expressions.find(row => row.events.length > 0).events[0].point.node.tag;
        },
    ],
    [
        "a statement twice in one sequence",
        "one parent for each statement",
        body => {
            const { children } = rows(body, "children").find(row => row.kind.value.children.length > 1).kind.value;
            children.push(structuredClone(children.at(-1)));
        },
    ],
    [
        "an exit that continues at no entry",
        "the next part of an exit exists",
        body => {
            const { entries } = body.rows.cleanup.all;
            entries[0].success = { tag: "EntryKey", value: { position: entries.length } };
        },
    ],
    [
        "an exit that comes back to its entry",
        "the path of an exit ends",
        body => {
            body.rows.cleanup.all.entries[0].success = { tag: "EntryKey", value: { position: 0 } };
        },
    ],
]) {
    test(`report: ${title}`, () => {
        const body = bodyOf(waiting, "run");
        change(body);
        assert.throws(() => checkRelations(api, body, exact), { message: new RegExp("^" + relation) });
    });
}

test("report: a call gives every input", () => {
    const body = bodyOf(waiting, "run");
    const target = bodyOf(waiting, "pair");
    const bodies = new Map([[call(body).target.target.value.position, target]]);
    checkCalls(api, body, bodies, exact);
    target.signature.parameters.pop();
    assert.throws(() => checkCalls(api, body, bodies, exact), /^AssertionError.*a call gives every input/);
});
