import assert from "node:assert/strict";
import { before, test } from "node:test";
import { outcome } from "../escapes/outcomes.mjs";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/instances/closure.tsonic.ts", {
        roots: ["test/instances/structure.tsonic.ts", "test/instances/selection.tsonic.ts"],
    });
});

test("two specializations of one template have independent sites and decisions", () => {
    assert.equal(client.repeated(), true);
});
test("an empty branch survives exactly on the chosen edge, after any evaluation", () => {
    for (const yes of [true, false]) {
        for (const effect of [true, false]) {
            assert.equal(client.fold(yes, effect), true);
        }
    }
});
test("a false branch without an else retains its condition scope at the original evaluation", () => {
    assert.equal(client.foldedBoundary(), true);
});
test("bare declarations depend on live uses, captures and later writes before numbering", () => {
    assert.equal(client.declared(0), true, "no unused statement, binding or slot");
    assert.equal(client.declared(1), true, "the initializer still runs");
    assert.equal(client.declared(2), true, "a typed read needs its binding");
    assert.equal(client.declared(3), true, "a capture needs its binding");
    assert.equal(client.declared(4), true, "a proof write needs the destination slot");
    assert.equal(client.declared(5), true, "an initializer with no installation keeps its evaluation alone");
});
test("compaction closes gaps in ordinals and splits a converted use before its consumer", () => {
    assert.equal(client.compact(false), true);
    assert.equal(client.compact(true), true);
});
test("loop retries clear choices and quiet handlers from the discarded round", () => {
    assert.equal(client.retry(), true);
});
test("foreign owners and invalid phase positions cannot be carried into an application", () => {
    assert.throws(() => client.invalid(0), /fresh rows/);
    assert.throws(() => client.invalid(1), /[Ff]oreign|[Ss]tale/);
    assert.throws(() => client.invalid(2), /phase/);
    assert.throws(() => client.invalid(3), /No such output/);
});

test("failed pattern acquisitions, traversal and nested offer points, and generated fields survive compaction", () => {
    assert.equal(client.transfer(), true);
});
test("repeated compaction preserves the selected conditional result and the effects at its original use", () => {
    for (const yes of [true, false]) {
        for (const effect of [true, false]) {
            assert.equal(client.conditional(yes, effect), true);
        }
    }
});

test("actual selection follows only the live typed closure and its literal when both proof arms are empty", () => {
    assert.equal(client.selected(true), true);
    assert.equal(client.selected(false), true);
});

test("a silenced handler disappears and only a remaining finalizer retains the protected statement", () => {
    assert.equal(client.quiet(false), true);
    assert.equal(client.quiet(true), true);
});

test("the generated clone keeps its second-field failure and the exact selected invocation after both rewrites", () => {
    assert.equal(client.generated(), true);
});

test("quotation relocation and operandless array fill survive both passes", () => {
    assert.equal(client.forms(), true);
});

test("switch constants follow surviving equalities and disappear when a decided predicate still runs", () => {
    assert.equal(client.labelConstants(false), true);
    assert.equal(client.labelConstants(true), true);
});
test("switch labels preserve the reached effects, decision owner, shared miss and group-local proof literal", () => {
    for (const guard of [true, false]) {
        for (const effect of [true, false]) {
            for (const answer of [true, false]) {
                assert.equal(
                    client.labelSelection(guard, effect, answer),
                    true,
                    JSON.stringify({ guard, effect, answer }),
                );
            }
        }
    }
});

test("a pattern bound precedes one conditional destination and the right side is kept only on a possible write", () => {
    for (const presence of [true, false]) {
        for (const when of [true, false]) {
            for (const answer of [null, true, false]) {
                assert.equal(
                    client.conditionalStore(presence, when, answer),
                    true,
                    JSON.stringify({ presence, when, answer }),
                );
            }
        }
    }
});

test("an optional loop step survives exactly when the generic body can reach it", () => {
    for (const exit of ["return;", "break;", "if (i === 1) continue; return;"]) {
        const source = `
            function f<T>(x: T): void { for (let i = 0; i < 2; i += 1) { ${exit} } }
            export function run(): void { f<int32>(1); }
        `;
        assert.equal(outcome({ source, library: true }), "accepted", exit);
    }
});

test("a folded conditional lends its retained literal to the original call", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        function stop(): never { throw new Error("stop"); }
        function set<T extends Copy>(a: mut<T | null>, n: int32): void { a = null; }
        function f<T extends Copy>(v: T): int32 {
            let x: T | null = v;
            set<T>(x, x === null ? stop() : 0);
            return x === null ? 1 : 2;
        }
        export function run(): int32 { return f<int32>(5); }
    `;
    assert.equal(outcome({ source, library: true }), "accepted");
});

test("a conversion moves a later check without renaming the original read", () => {
    assert.equal(client.convertedPhase(false), true);
    assert.equal(client.convertedPhase(true), true);
});
test("a folded parent retains its own failing observation after the surviving child's phase", () => {
    assert.equal(client.foldedPhase(false), true);
    assert.equal(client.foldedPhase(true), true);
});
test("a missing plan, foreign stamp and invalid local point cannot assert phase identity", () => {
    assert.throws(() => client.invalidPhase(0), /Missing template or wrong phase owner/);
    assert.throws(() => client.invalidPhase(1), /Missing template or wrong phase owner/);
    assert.throws(() => client.invalidPhase(2), /Missing template phase occurrence/);
    assert.throws(() => client.invalidPhase(3), /Missing phase of a template occurrence/);
});
