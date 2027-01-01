import { extractionTests } from "./field-extractions.mjs";
import { unionTests } from "./union-suppliers.mjs";
import { test } from "node:test";
import { compileEntries, readBody } from "../bodies.mjs";
import assert from "node:assert/strict";
import { readFileOfCases } from "../../cases/read.mjs";
import { checked, selection } from "../bodies/readings.mjs";
import { followCleanup } from "../bodies/execution/selected/cleanup.mjs";

async function example(api, name) {
    const cases = await readFileOfCases(
        new URL("../../cases/corpus/", import.meta.url),
        "failure/releases/remaining-parts",
    );
    return selection(api, cases.find(row => row.content.name === name).content, "run");
}

function statements(api, body) {
    const sequence = api.textStatement(body, body.root);
    return sequence.kind.value.children.map(ref => api.textStatement(body, ref));
}

function action(api, cleanup, key) {
    const start = cleanup.entries[key.position].start;
    assert.equal(api.variantStart(start), "StepRef");
    const ref = start.value;
    const step = cleanup.generals[ref.plan.position].steps[ref.position];
    assert.equal(api.variantStep(step), "Action");
    return step.value;
}

function invoke(api, body, use) {
    const row = api.textExpression(body, use.expression);
    assert.equal(api.variantExpression(row.kind), "Call");
    const call = row.kind.value;
    const event = row.events[call.invoke.phase];
    assert.deepEqual(event.point, call.invoke);
    assert.ok(event.reachable);
    assert.equal(api.variantTarget(call.target.target), "MachineTarget");
    assert.equal(api.variantMachine(call.target.target.value.operation), "ListAction");
    return { call, outcomes: api.eventAt(event, 0) };
}

// Direct invocation failure and the failure of a detached interval
// have different continuations, even at the same point.
function range(api, body, use, element) {
    const { call, outcomes } = invoke(api, body, use);
    assert.equal(outcomes.failed, null);
    assert.equal(body.signature.fails, true);
    for (const cleanup of [api.textCleanup(body), api.textFullCleanup(body)]) {
        const step = action(api, cleanup, outcomes.replacement);
        assert.equal(api.variantWork(step.work), "EndRange");
        assert.deepEqual(step.work.value.bounds, call.invoke);
        assert.deepEqual(step.work.value.source, call.inputs[0].save);
        assert.deepEqual(step.work.value.element, element);
        assert.equal(api.variantReason(step.failure.pending.reason), "Raise");
        assert.equal(api.variantArrival(step.failure.arrival), "Finish");
    }
    return outcomes.replacement;
}

export async function partialConstructor(api) {
    const selected = await example(api, "a-shortening-in-a-generic-constructor");
    const construct = api.textBody(selected, "construct", null);
    const initial = statements(api, construct)[0].kind.value.initial;
    const constructor = api.textExpression(construct, initial.expression).kind.value.target;
    assert.equal(constructor.fails, true);
    const body = api.textInstance(selected, constructor.target.value);
    const [first, clear] = statements(api, body);
    const field = api.textExpression(body, first.kind.value.place.expression).place;
    const b = body.signature.parameters[1];
    const key = range(api, body, clear.kind.value.value, api.textBinding(body, b.position).type);
    const cleanup = api.textCleanup(body);
    const failed = action(api, cleanup, key).failure;
    for (const failField of [false, true]) {
        const ended = [];
        const result = followCleanup(api, cleanup, failed.entry, "range", {
            end: work => {
                ended.push(work.value);
                return failField && ended.length === 1 ? "field" : null;
            },
        });
        assert.equal(result, failField ? "field" : "range");
        assert.equal(ended.length, 2);
        assert.deepEqual(ended[0].root, field.root);
        assert.equal(ended[0].path[0].value.index, 0);
        assert.deepEqual(ended[1].root.value, b);
        assert.deepEqual(ended[1].path, []);
    }
}

export async function listOperations(api) {
    const selected = await example(api, "shorten-replace-and-pop-fallible-items");
    const resize = api.textBody(selected, "resize", null);
    const seed = resize.signature.parameters[2];
    range(api, resize, statements(api, resize)[0].kind.value.value, api.textBinding(resize, seed.position).type);

    const set = api.textBody(selected, "set", null);
    const store = statements(api, set)[0];
    const replace = api.eventAt(store.events[store.kind.value.replace.phase], 0);
    const cleanup = api.textCleanup(set);
    const old = action(api, cleanup, replace.replacement);
    assert.equal(api.variantWork(old.work), "EndValue");
    const afterFailure = action(api, cleanup, old.failure.entry);
    assert.equal(api.variantWork(afterFailure.work), "Install");
    assert.deepEqual(afterFailure.work.value.entry, replace.replacement);
    assert.ok(cleanup.entries[replace.replacement.position].install);

    const take = api.textBody(selected, "take", null);
    const last = statements(api, take)[0].kind.value;
    const pop = invoke(api, take, last.initial);
    assert.equal(pop.outcomes.replacement, null);
    assert.equal(pop.outcomes.failed, null);
    assert.equal(take.signature.fails, true);
    const finish = api.textStatement(take, take.root);
    const outcome = api.eventAt(finish.events[finish.kind.value.fallthrough.phase], 0);
    const ends = [];
    followCleanup(api, api.textCleanup(take), outcome.left.value.transfer.entry, null, {
        end: work => {
            ends.push(work.value.root.value);
            return "popped";
        },
    });
    assert.deepEqual(ends, [last.binding]);
}

export function zeroFill(api) {
    const source = "export function run(): int32 { const a = new int32[3](); return a[0]; }";
    const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
    const initial = statements(api, body)[0].kind.value.initial;
    const fill = api.textExpression(body, initial.expression);
    assert.equal(api.variantExpression(fill.kind), "Fill");
    for (const event of fill.events) {
        const row = api.eventAt(event, 0);
        assert.equal(row.failed, null);
        assert.equal(row.replacement, null);
    }
}

function suggestedStorage(api) {
    const sample = compileEntries(
        api,
        [
            "function nested(count: int32): int32 {return count;}",
            "export function sum(count: int32, line: {amount: int32}): int32 {return nested(count) + line.amount;}",
        ].join("\n"),
    )("sum");
    const body = readBody(api, sample);
    const stems = body.expressions.map(({ row }) => [row.names.stem, row.names.firstSuffix]);
    for (const [stem, suffix] of [
        ["count", 2],
        ["line", 2],
        ["nestedResult", 1],
        ["amount", 1],
    ]) {
        assert.ok(
            stems.some(([name, n]) => name === stem && n === suffix),
            JSON.stringify(stems),
        );
    }
    for (const { value } of body.named("read")) {
        const binding = api.bindingAt(sample, value.root.value);
        assert.equal(binding.names.stem, binding.name);
        assert.equal(binding.names.firstSuffix, 2);
    }
}

export function selectionTests(client) {
    extractionTests(client);
    unionTests(client);
    test("generator condition replacements are distinct from the loop advance", () => {
        const api = client();
        const body = readBody(
            api,
            compileEntries(
                api,
                'import { Sequence } from "lang:sequences"; export function* values(n: owned<int32>): Sequence<int32> { for(let i:int32=0;i<n;i+=1) if(i%3!==0) yield i; }',
            )("values"),
        );
        assert.ok(body.named("loop")[0].row.counted);
        const plan = api.cleanupOf(body.sample, false);
        const replacement = name => {
            const events = body.named(name)[0].events;
            const event = events.find(e => e.outcomes.value.replacement != null);
            return plan.entries[event.outcomes.value.replacement.position];
        };
        const branch = replacement("branch");
        const advance = replacement("update");
        assert.notDeepEqual(branch.key, advance.key);
        assert.deepEqual(branch.sample, [branch.install.occupied]);
        const start = branch.start.value;
        const work = plan.generals[start.plan.position].steps[start.position].value;
        assert.ok(
            work.before.some(change => change.value && change.guard.position === branch.install.occupied.position),
        );
        assert.equal(advance.install.occupied, true);
    });

    test("saved choices keep the formal name of each constructor argument", () => {
        const api = client();
        const entries = compileEntries(
            api,
            `
            class Contract {
                sends: boolean;
                shares: boolean;
                once: boolean;
                constructor(sends: boolean, shares: boolean, once: boolean) {
                    this.sends = sends;
                    this.shares = shares;
                    this.once = once;
                }
            }
            export function run(previous: Contract | null, sends: boolean, shares: boolean, once: boolean): boolean {
                const contract = new Contract(
                    sends || (previous !== null && previous.sends),
                    shares || (previous !== null && previous.shares),
                    once || (previous !== null && previous.once),
                );
                return contract.sends;
            }
        `,
        );
        const body = readBody(api, entries("run"));
        const inputs = body.named("call").find(row => row.value.inputs.length === 3).value.inputs;
        for (const [index, formal] of ["sends", "shares", "once"].entries()) {
            const input = inputs[index];
            assert.equal(body.expression(input).row.names.stem, formal);
            assert.ok(input.save, formal);
            const binding = api.bindingAt(body.sample, input.save);
            assert.equal(binding.name, null);
            assert.equal(binding.names.stem, formal);
            assert.equal(binding.names.firstSuffix, 2);
        }
    });

    test("stored calls keep authored destinations and offer noun, type and result in order", () => {
        const api = client();
        const inspect = source => readBody(api, compileEntries(api, source)("run"));
        const examples = [
            ["readName", ["+", "name", "+", "read", "name", "result"]],
            ["getURLPath", ["+", "url", "path", "+", "get", "url", "path", "result"]],
            ["toName", ["+", "name", "+", "to", "name", "result"]],
            ["fifth", ["+", "fifth", "result"]],
            ["find", ["+", "find", "result"]],
            ["next", ["+", "step", "+", "next", "result"]],
            ["island", ["+", "island", "result"]],
        ];
        for (const [name, expected] of examples) {
            const body = inspect(
                "function " + name + "(): int32 {return 1;} export function run(): int32 { return " + name + "(); }",
            );
            assert.deepEqual([...api.candidateNames(body.named("call")[0].row)], expected);
        }
        const local = inspect(
            "class Position {constructor() {}} function createPoint(): Position {return new Position();} export function run(): Position {const myPoint = createPoint(); return move(myPoint);}",
        );
        assert.deepEqual(
            [...api.candidateNames(local.named("call")[0].row)],
            ["=", "myPoint", "+", "point", "+", "position", "+", "create", "point", "result"],
        );
        const param = inspect(
            "function find(): int32 {return 1;} function show(itemCount: int32): int32 {return itemCount;} export function run(): int32 {return show(find());}",
        );
        assert.ok(param.named("call").some(({ row }) => row.names.stem === "itemCount"));
        const field = inspect(
            "function find(): int32 {return 1;} export function run(): {totalSize: int32} {return {totalSize: find()};}",
        );
        assert.deepEqual(
            [...api.candidateNames(field.named("call")[0].row)],
            ["=", "totalSize", "+", "find", "result"],
        );
        const items = inspect("export function run(lines: int32[4], i: uint32): int32 {return lines[i];}");
        assert.deepEqual([...api.candidateNames(items.named("projection")[0].row)], ["+", "line", "+", "item"]);
    });

    test("qualifiers come from the selected owner, role, arm and destination", () => {
        const api = client();
        const inspect = source => {
            const assembly = checked(api, { library: true, source });
            const body = readBody(api, api.sample(assembly, "run"));
            for (const { row } of body.named("projection")) {
                assert.deepEqual([...api.projectedNames(assembly, body.sample, row)], [...api.candidateNames(row)]);
            }
            return body;
        };
        const items = inspect("export function run(lines:int32[4], i:uint32):int32 {return lines[i];}");
        assert.equal(items.named("projection").length, 1);
        const field = inspect("export function run(invoice: {amount:int32}):int32 {return invoice.amount;}");
        assert.deepEqual(
            [...api.candidateNames(field.named("projection")[0].row)],
            ["+", "amount", "+", "invoice", "amount"],
        );
        const read = field.named("read")[0].row;
        assert.deepEqual(
            [...api.associatedNames(read)],
            [
                "savedInvoice",
                "capturedInvoice",
                "previousInvoice",
                "nextInvoice",
                "invoiceIndex",
                "branch",
                "invoiceValue",
                "invoiceResult",
                "invoiceArgument",
                "invoiceReceiver",
                "invoiceCapture",
                "invoiceEnvironment",
                "invoiceCallback",
                "invoiceGroup",
                "invoiceSequence",
                "invoiceCondition",
                "invoiceField",
                "invoiceError",
                "invoiceLive",
            ],
        );
        for (const [source, expected] of [
            [
                "export function run(choice: int32 | string):int32 {if(is<int32>(choice)) return choice; return 0;}",
                ["int32", "string"],
            ],
            [
                "type Invoice = { amount: int32 }; export function run(choice: Invoice | boolean):int32 {if(is<Invoice>(choice)) return choice.amount; return 0;}",
                ["boolean", "invoice"],
            ],
        ]) {
            const assembly = checked(api, { library: true, source });
            const body = readBody(api, api.sample(assembly, "run"));
            const value = body.named("read")[0].row;
            assert.deepEqual([...api.armWords(assembly, body.sample, value)].sort(), expected);
        }
        const arms = inspect(
            "class Meant {n: int32; constructor(){this.n=1;}} export function run(choice: Meant | boolean):int32 {if(is<Meant>(choice)) return choice.n; return 0;}",
        );
        assert.ok(arms.named("projection").some(({ row }) => row.names.stem === "meant"));
        const optional = inspect(
            "export function run(invoice: int32 | null):int32 {return invoice === null ? 0 : invoice;}",
        );
        assert.ok(optional.named("projection").some(({ row }) => row.names.stem === "invoice"));
        const branch = inspect(
            "function readSize():int32{return 1;} export function run(valid:boolean):int32 {const total = valid ? readSize() : 0; return total;}",
        );
        assert.deepEqual(
            [...api.candidateNames(branch.named("call")[0].row)],
            ["=", "total", "+", "size", "+", "read", "size", "result"],
        );
    });

    test("a uint32 mask discharges only a proved fixed-array bound and keeps selector effects", () => {
        const api = client();
        for (const [type, selector, checked] of [
            ["int32[4]", "position(i) & 3", false],
            ["int32[4]", "3 & position(i)", false],
            ["int32[4]", "position(i) & 4", true],
            ["int32[4]", "position(i) | 3", true],
            ["int32[4]", "position(i) & mask", true],
            ["int32[]", "position(i) & 3", true],
        ]) {
            const source =
                "function position(i: mut<uint32>): uint32 { i += 1; return i; } " +
                "export function run(xs: " +
                type +
                ", i: mut<uint32>): int32 { const mask: uint32 = 3; return xs[" +
                selector +
                "];}";
            const body = readBody(api, compileEntries(api, source)("run"));
            const element = body.named("projection")[0].value.part.value;
            const event = body.event(element.bounds);
            assert.equal(event.check !== null, checked, type + selector);
            assert.equal(api.hasFailure(event), checked);
            assert.equal(body.named("call").length, 1);
            assert.equal(body.expression(element.selector).name, "scalar");
        }
    });

    test("storage suggestions preserve the origin of each read, field and call", () => suggestedStorage(client()));
    test("counted loops require a private integer, stable bound and strict unit step", () => {
        const api = client();
        const examples = [
            ["plain", "i < n", "i += 1", "", true],
            ["store", "i < n", "i = i + 1", "", true],
            ["last", "i < 2147483647", "i += 1", "", true],
            ["inclusive", "i <= n", "i += 1", "", false],
            ["stride", "i < n", "i += 2", "", false],
            ["changesCounter", "i < n", "i += 1", "i += 1;", false],
            ["changesLimit", "i < limit", "i += 1", "limit -= 1;", false],
            ["computed", "i < f(n)", "i += 1", "", false],
            ["sameCounter", "i < i", "i += 1", "", false],
        ];
        const results = [];
        for (const [name, test, step, body] of examples) {
            const code =
                "function f(x: int32): int32 {return x;} export function run(n: int32): int32 { " +
                "let total: int32 = 0; let limit = n; for (let i: int32 = 0; " +
                test +
                "; " +
                step +
                ") { total += i; " +
                body +
                " } return total; }";
            const sample = compileEntries(api, code)("run");
            const selected = readBody(api, sample);
            const loop = selected.named("loop")[0].row;
            const range = loop.counted;
            results.push([name, range !== null]);
            if (range !== null) {
                assert.equal(api.bindingAt(sample, range.counter).name, "i");
                assert.equal(range.step, 1);
                assert.equal(range.start.owner.serial, range.counter.owner.serial);
                assert.equal(range.end.owner.serial, range.counter.owner.serial);
                assert.equal(selected.expressions[range.start.position].name, "literal");
                assert.ok(["read", "literal"].includes(selected.expressions[range.end.position].name));
            }
            assert.ok(
                selected.statements.filter(({ name }) => name !== "loop").every(({ row }) => row.counted === null),
            );
        }
        assert.deepEqual(
            results,
            examples.map(([name, , , , expected]) => [name, expected]),
        );
    });
}
