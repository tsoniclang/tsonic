import assert from "node:assert/strict";

// Only selected occurrences, events and bindings are visible on this side.
// Use the exact suspended live set instead of keeping the whole activation.
export function selectedFlow(api, body, names, literal, script) {
    let values = new Map(body.signature.parameters.map((ref, i) => [ref.position, script.inputs[i]]));
    if (body.signature.receiver !== null) {
        values.set(body.signature.receiver.position, script.receiver);
    }
    function get(ref) {
        api.textBinding(body, ref.position);
        assert.ok(values.has(ref.position), "absent selected binding " + ref.position);
        return values.get(ref.position);
    }
    function event(point) {
        const id = point.node.value;
        const node =
            api.variantOccurrence(point.node) === "ExpressionRef"
                ? api.textExpression(body, id)
                : api.textStatement(body, id);
        const result = node.events[point.phase];
        assert.deepEqual(result.point, point);
        assert.ok(result.reachable);
        return result;
    }
    // A visible departure may cross several cleanup entries. Never hunt
    // through unnamed events for work omitted by the published departure.
    function depart(outcome, result) {
        if (!outcome || api.variantOutcome(outcome) === "ContinueHere") {
            return result;
        }
        assert.equal(api.variantOutcome(outcome), "Path");
        const cleanup = api.textCleanup(body);
        let key = outcome.value.transfer.entry;
        const seen = new Set();
        for (;;) {
            assert.ok(!seen.has(key.position), "cleanup cycle");
            seen.add(key.position);
            const entry = cleanup.entries[key.position];
            const start = api.variantStart(entry.start);
            if (start === "OrderedStart") {
                const region = cleanup.regions[entry.scope.position];
                assert.equal(api.variantRegion(region.form), "Ordered");
                for (const end of region.form.value.ends.slice(entry.start.value.index)) {
                    assert.equal(end.condition, null);
                    assert.equal(api.variantWork(end.work), "EndValue");
                    const work = end.work.value;
                    assert.equal(api.variantRoot(work.value.root), "BindingRef");
                    const failure = script.end(get(work.value.root.value), work.type, work.hook);
                    if (failure) {
                        assert.ok(end.fails);
                        assert.equal(api.variantArrival(entry.onFailure.arrival), "Finish");
                        result = failure;
                    }
                }
            } else {
                assert.equal(start, "NoWork");
            }
            if (api.variantSuccess(entry.success) === "Arrive") {
                return result;
            }
            key = entry.success.value;
        }
    }
    function test(use) {
        const result = expression(use);
        assert.equal(api.phaseName(event(use.decision).phase), "Test");
        return result;
    }
    function observe(use, value) {
        assert.ok(event(use.observe));
        if (use.save !== null) {
            values.set(use.save.position, value);
        }
        return value;
    }
    const rangeError = { raised: "The index is out of range" };
    function expression(use) {
        const node = api.textExpression(body, use.expression);
        const op = node.kind.value;
        const kind = api.variantExpression(node.kind);
        switch (kind) {
            case "Literal":
                return literal(op.constant);
            case "Read":
                return get(op.root.value);
            case "ShortCircuit": {
                const left = test(op.left);
                return left === op.decisive ? left : expression(op.right);
            }
            case "Compare":
                assert.equal(op.relation.label, "equal");
                return expression(op.left) === expression(op.right);
            case "Projection": {
                if (api.variantPart(op.part) === "Field") {
                    return expression(op.base).fields[op.part.value.position];
                }
                assert.equal(api.variantPart(op.part), "Element");
                const list = expression(op.base);
                const { selector, bounds } = op.part.value;
                const index = expression(selector);
                assert.equal(api.phaseName(event(bounds).phase), "Check");
                if (!script.check(index, list.length)) {
                    assert.equal(api.variantOutcome(event(bounds).outcomes.value.failed), "Path");
                    throw rangeError;
                }
                assert.ok(bounds.phase < use.observe.phase);
                script.log.push("observe " + list[index]);
                return list[index];
            }
            case "Call": {
                const args = op.inputs.map(child => observe(child, expression(child)));
                assert.equal(api.phaseName(event(op.handoff).phase), "Handoff");
                assert.equal(api.phaseName(event(op.invoke).phase), "Invoke");
                const targetKind = api.variantTarget(op.target.target);
                if (targetKind === "MachineTarget") {
                    assert.equal(op.target.target.value.operation.value.action.label, "Error");
                    return args[0];
                }
                if (targetKind === "External") {
                    return script.external(op.target.target.value, args);
                }
                assert.equal(targetKind, "Instance");
                return script.invoke(
                    names[op.target.target.value.position],
                    args.map((value, i) => (op.inputs[i].save === null ? value : get(op.inputs[i].save))),
                );
            }
            case "Wait": {
                const task = expression(op.task);
                const wait = op.waiting;
                const [state] = wait.cases;
                assert.equal(wait.cases.length, 1);
                assert.ok(state.deliveries.some(x => api.variantDelivery(x) === "ValueDelivery"));
                values.set(state.outstanding.position, task);
                assert.deepEqual(wait.point, wait.pending);
                script.log.push(script.ready ? "ready" : "pending");
                if (!script.ready || wait.turnRequired) {
                    const saved = new Map();
                    for (const ref of state.live) {
                        if (values.has(ref.position)) {
                            saved.set(ref.position, get(ref));
                        }
                    }
                    values = saved;
                    script.log.push("turn");
                }
                const point = script.ready ? wait.ready : wait.resume;
                assert.equal(api.phaseName(event(point).phase), "Resume");
                const result = get(state.outstanding).result;
                script.log.push("resume " + result);
                return result;
            }
            default:
                assert.fail("unexpected selected flow expression " + kind);
        }
    }

    function request(wait) {
        const [state] = wait.cases;
        assert.equal(wait.cases.length, 1);
        assert.ok(state.deliveries.some(d => api.variantDelivery(d) === "RequestDelivery"));
        if (script.request()) {
            return null;
        }
        const closed = event(wait.point).outcomes.value.closed;
        assert.equal(api.variantOutcome(closed), "Path");
        const { arrival, continuation } = closed.value.transfer;
        if (api.variantArrival(arrival) === "FinalizeAt") {
            const replacement = statement(arrival.value.body);
            if (replacement) {
                return replacement;
            }
            assert.deepEqual(continuation.map(api.variantArrival), ["Finish"]);
        } else {
            assert.equal(api.variantArrival(arrival), "Finish");
        }
        return { closed: true };
    }

    function statement(ref) {
        const { kind, events } = api.textStatement(body, ref);
        const op = kind.value;
        const type = api.variantStatement(kind);
        switch (type) {
            case "Sequence":
                for (const child of op.children) {
                    const result = statement(child);
                    if (result) {
                        return result;
                    }
                }
                if (script.end) {
                    const exits = event(op.fallthrough).outcomes.value;
                    return depart(exits.completed ?? exits.left, null);
                }
                break;
            case "Branch": {
                const branch = test(op.test) ? op.yes : op.no;
                return branch === null ? null : statement(branch);
            }
            case "Declare": {
                values.set(op.binding.position, expression(op.initial));
                return depart(event(op.complete).outcomes.value.completed, null);
            }
            case "ThrowValue":
                return { raised: expression(op.error) };
            case "Protected": {
                const result = statement(op.body);
                if (result) {
                    return result;
                }
                return statement(op.finalizer);
            }
            case "Offer": {
                const value = expression(op.value);
                assert.ok(event(op.transfer));
                assert.ok(op.transfer.phase < op.waiting.point.phase);
                script.log.push("offer " + value);
                if (script.pauseOnOffer) {
                    return { close: () => request(op.waiting) };
                }
                return request(op.waiting);
            }
            case "Loop":
                assert.equal(op.testAfterBody, false);
                assert.equal(op.initial, null);
                assert.equal(op.step, null);
                while (test(op.test)) {
                    const result = statement(op.body);
                    if (result) {
                        return result;
                    }
                }
                break;
            case "Evaluate":
                expression(op.value);
                break;
            case "ReturnValue": {
                const result = { returned: expression(op.value) };
                if (!script.end) {
                    return result;
                }
                const exits = events.filter(e => api.phaseName(e.phase) === "Leave" && e.outcomes.value.left);
                assert.equal(exits.length, 1);
                return depart(exits[0].outcomes.value.left, result);
            }
            default:
                assert.fail("unexpected selected flow statement " + type);
        }
        return null;
    }
    try {
        if (body.initial !== null) {
            const closed = request(body.initial);
            if (closed) {
                return closed;
            }
        }
        return statement(body.root) ?? { returned: undefined };
    } catch (error) {
        if (error === rangeError) {
            return error;
        }
        throw error;
    }
}
