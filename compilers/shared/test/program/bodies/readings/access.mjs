import assert from "node:assert/strict";

// Traverse the published operands without interpreting the host's numeric
// union tags. References are leaves. Each referenced row is read separately
// through the typed client, including rows outside the reachable prefix.
function operands(value, visit) {
    if (value === null || typeof value !== "object") {
        return;
    }
    if ("expression" in value && "access" in value && "observe" in value && "handoff" in value) {
        visit(value);
        return;
    }
    for (const field of Object.values(value)) {
        operands(field, visit);
    }
}

export function checkAccess(api, body, proof) {
    const expected = new Map(proof.loads.map(load => [load.expression, load]));
    const launches = new Map(proof.starts.map(start => [start.expression, start]));
    const literals = new Map(proof.literals.map(text => [text.expression, text.constant]));
    assert.equal(literals.size, proof.literals.length, "duplicate device literal");
    assert.equal(expected.size, proof.loads.length, "duplicate verified read");
    assert.equal(launches.size, proof.starts.length, "duplicate verified start");
    const seen = new Set();
    const check = (kind, statement, parent) =>
        operands(kind.value, use => {
            const index = use.expression.position;
            const load = expected.get(index);
            if (!load) {
                return;
            }
            assert.equal(use.expression.owner.serial, body.owner.serial, "stale read");
            assert.equal(load.statement, statement, "changed read parent");
            assert.equal(load.parent, parent, "changed read parent");
            assert.ok(!seen.has(index), "repeated read " + index);
            seen.add(index);
            assert.equal(api.variantAccess(use.access), load.access, "read access at expression " + index);
        });

    for (const id of proof.statements) {
        check(api.textStatement(body, id).kind, true, id.position);
    }
    for (const id of proof.expressions) {
        const { kind } = api.textExpression(body, id);
        const name = api.variantExpression(kind);
        const index = id.position;
        if (literals.has(index)) {
            assert.equal(name, "Literal", "missing device literal");
            assert.equal(kind.value.constant.position, literals.get(index), "changed device literal");
        } else {
            assert.equal(
                name === "Read" || name === "Projection",
                expected.has(index),
                "changed read at expression " + index,
            );
        }
        const start = launches.get(index);
        assert.equal(name === "Start", start !== undefined, "changed start at expression " + index);
        if (start) {
            assert.equal(kind.value.task.expression.owner.serial, body.owner.serial, "stale start");
            assert.equal(kind.value.task.expression.position, start.task, "changed task at expression " + index);
            assert.equal(kind.value.background, start.background, "background transfer at expression " + index);
        }
        check(kind, false, index);
    }
    assert.equal(seen.size, expected.size, "missing published read");
}
