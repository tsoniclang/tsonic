import assert from "node:assert/strict";

// Read only the public tree and projected cleanup. A failing child leaves
// through its own invocation. It never reaches the parent's handoff.
export function runSelected(api, body, targets, inputs, calls) {
    const bindings = new Map(body.signature.parameters.map((ref, i) => [ref.position, inputs[i]]));
    const cleanup = api.textCleanup(body);
    function local(root) {
        assert.equal(api.variantRoot(root), "BindingRef");
        const ref = root.value;
        api.textBinding(body, ref.position);
        assert.ok(bindings.has(ref.position), "uninitialized binding");
        return bindings.get(ref.position);
    }

    function failed(event, result) {
        assert.equal(api.variantContexts(event.outcomes), "Outcomes");
        const failure = event.outcomes.value.failed;
        assert.equal(api.variantOutcome(failure), "Path");
        let departure = failure.value.transfer;
        const seen = new Set();
        for (;;) {
            const key = departure.entry;
            assert.ok(!seen.has(key.position), "cyclic failure continuation");
            seen.add(key.position);
            const entry = cleanup.entries[key.position];
            const route = api.variantFailure(entry.failure);
            if (route === "PassOn") {
                return result;
            }
            assert.equal(route, "EnterCleanup");
            const work = cleanup.entries[entry.failure.value.entry.position];
            assert.equal(api.variantStart(work.start), "OrderedStart");
            const { form } = cleanup.regions[work.scope.position];
            assert.equal(api.variantRegion(form), "Ordered");
            let replacement = null;
            for (const end of form.value.ends.slice(work.start.value.index)) {
                assert.equal(end.condition, null);
                assert.equal(api.variantWork(end.work), "EndValue");
                const error = calls.end(local(end.work.value.value.root), "caller", end.work.value.hook);
                if (error !== null) {
                    assert.ok(end.fails);
                    replacement = error;
                }
            }
            if (replacement === null) {
                return result;
            }
            result = replacement;
            departure = work.onFailure;
            assert.ok(departure, "missing end failure continuation");
        }
    }

    function expression(use) {
        const node = api.textExpression(body, use.expression);
        const kind = api.variantExpression(node.kind);
        const op = node.kind.value;
        if (kind === "Read") {
            return { returned: local(op.root) };
        }
        assert.equal(kind, "Call");
        assert.equal(api.variantTarget(op.target.target), "Instance");
        const name = targets.get(op.target.target.value.position);
        const args = [];
        for (const child of op.inputs) {
            const result = expression(child);
            if ("raised" in result) {
                return result;
            }
            if (child.save !== null) {
                bindings.set(child.save.position, result.returned);
            }
            assert.deepEqual(child.handoff, op.handoff);
            args.push(result.returned);
        }
        assert.ok(op.handoff.phase < op.invoke.phase);
        assert.equal(api.phaseName(node.events[op.handoff.phase].phase), "Handoff");
        const invoke = node.events[op.invoke.phase];
        assert.equal(api.phaseName(invoke.phase), "Invoke");
        const result = calls.invoke(name, args);
        return "raised" in result ? failed(invoke, result) : result;
    }

    const block = api.textStatement(body, body.root).kind;
    assert.equal(api.variantStatement(block), "Sequence");
    assert.equal(block.value.children.length, 1);
    const statement = api.textStatement(body, block.value.children[0]).kind;
    assert.equal(api.variantStatement(statement), "ReturnValue");
    return expression(statement.value.value);
}
