import assert from "node:assert/strict";
import { enterRegion, followCleanup } from "./selected-cleanup.mjs";

// Only selected occurrences, events and bindings are visible on this side.
// Use the exact suspended live set instead of keeping the whole activation.
export function selectedFlow(api, body, literal, script) {
    const cleanup = api.textCleanup(body);
    const flags = new Map();
    let values = new Map(body.signature.parameters.map((ref, i) => [ref.position, script.inputs[i]]));
    if (body.signature.receiver !== null) {
        values.set(body.signature.receiver.position, script.receiver);
    }
    const constructing = api.variantForm(body.form) === "ConstructorBody";
    if (constructing) {
        values.set(body.form.value.receiver.position, { fields: [] });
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
        return followCleanup(
            api,
            cleanup,
            outcome.value.transfer.entry,
            result,
            work => {
                assert.equal(api.variantRoot(work.value.root), "BindingRef");
                return script.end(get(work.value.root.value), work.type, work.hook);
            },
            null,
            flags,
        );
    }
    let closing = null;
    function exits(event) {
        const contexts = event.outcomes;
        if (api.variantContexts(contexts) === "Outcomes") {
            return contexts.value;
        }
        const matches = contexts.value.filter(row =>
            closing === null
                ? row.context.closing.length === 0
                : row.context.closing.some(
                      point =>
                          point.phase === closing.phase && point.node.value.position === closing.node.value.position,
                  ),
        );
        assert.equal(matches.length, 1, "ambiguous departure context");
        return matches[0];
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
    function acquire(op, value) {
        if (op.acquire !== null) {
            const at = event(op.acquire);
            assert.equal(api.phaseName(at.phase), "Acquire");
            const failure = depart(exits(at).completed, null);
            assert.equal(failure, null, "unexpected failure during acquisition");
        }
        return value;
    }
    function expression(use) {
        const node = api.textExpression(body, use.expression);
        const op = node.kind.value;
        const kind = api.variantExpression(node.kind);
        switch (kind) {
            case "Literal":
                return literal(op.constant);
            case "Read":
                return acquire(op, get(op.root.value));
            case "Negate":
                return !expression(op.value);
            case "ShortCircuit": {
                const left = test(op.left);
                return left === op.decisive ? left : expression(op.right);
            }
            case "Compare": {
                const left = expression(op.left);
                const right = expression(op.right);
                const relation = op.relation.label;
                assert.ok(["equal", "not equal", "greater"].includes(relation));
                const answer =
                    relation === "greater" ? left > right : relation === "equal" ? left === right : left !== right;
                if (script.comparisons) {
                    script.log.push(relation + " " + answer);
                }
                return answer;
            }
            case "TypeTest": {
                assert.deepEqual(op.types, [script.absent]);
                const absent = expression(op.value) === null;
                script.log.push("absent " + absent);
                return absent;
            }
            case "Scalar": {
                assert.equal(op.operation.policy.label, "Wrapping");
                const operator = op.operation.operator.label;
                assert.ok(["Add", "Subtract"].includes(operator));
                const left = expression(op.left),
                    right = expression(op.right);
                return (operator === "Add" ? left + right : left - right) | 0;
            }
            case "Projection": {
                if (api.variantPart(op.part) === "ArmValue") {
                    const value = expression(op.base);
                    assert.notEqual(value, null);
                    return acquire(op, value);
                }
                if (api.variantPart(op.part) === "Field") {
                    return acquire(op, expression(op.base).fields[op.part.value.position]);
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
                return acquire(op, list[index]);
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
                    op.target.target.value,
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
                if (!script.ready || script.deferReady) {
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
            closing = wait.point;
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
                enterRegion(flags, cleanup.regions[op.scope.position]);
                for (const child of op.children) {
                    const result = statement(child);
                    if (result) {
                        return result;
                    }
                }
                if (script.end) {
                    const outcome = exits(event(op.fallthrough));
                    return depart(outcome.completed ?? outcome.left, null);
                }
                break;
            case "Branch": {
                const branch = test(op.test) ? op.yes : op.no;
                return branch === null ? null : statement(branch);
            }
            case "Declare": {
                values.set(op.binding.position, expression(op.initial));
                const outcome = exits(event(op.complete));
                assert.equal(outcome.replacement, null, "plain initialization cannot replace an owner");
                return depart(outcome.completed, null);
            }
            case "Traversal": {
                assert.equal(api.variantProtocol(op.protocol), "Elements");
                assert.equal(api.variantDeliveryAccess(op.deliver.access), "Lend");
                assert.equal(op.waiting, null);
                const items = observe(op.source, expression(op.source));
                for (const value of items) {
                    assert.equal(api.phaseName(event(op.request).phase), "Request");
                    assert.equal(api.phaseName(event(op.deliver.point).phase), "Deliver");
                    script.log.push("observe " + value);
                    values.set(op.item.position, value);
                    const result = statement(op.body);
                    if (result) {
                        return result;
                    }
                    event(op.onContinue);
                }
                event(op.request);
                event(op.exhausted);
                script.log.push("exhausted");
                break;
            }
            case "Update": {
                const destination = api.textExpression(body, op.place.expression).kind;
                assert.equal(api.variantExpression(destination), "Read");
                assert.equal(op.operation.operator.label, "Add");
                assert.equal(op.operation.policy.label, "Wrapping");
                const binding = destination.value.root.value;
                event(op.old);
                const prior = get(binding);
                const right = expression(op.right);
                event(op.compute);
                const value = (prior + right) | 0;
                event(op.replace);
                assert.equal(api.phaseName(event(op.install).phase), "Install");
                values.set(binding.position, value);
                break;
            }
            case "Store": {
                assert.equal(op.condition, null);
                const target = api.textExpression(body, op.place.expression).kind;
                const destination = target.value;
                let store;
                if (api.variantExpression(target) === "Projection") {
                    assert.equal(api.variantPart(destination.part), "Field");
                    const base = expression(destination.base);
                    store = value => {
                        base.fields[destination.part.value.position] = value;
                    };
                } else {
                    assert.equal(api.variantExpression(target), "Read");
                    store = value => values.set(destination.root.value.position, value);
                }
                const value = expression(op.value);
                assert.equal(api.phaseName(event(op.install).phase), "Install");
                store(value);
                break;
            }
            case "ThrowValue":
            case "ReturnValue": {
                const result =
                    type === "ThrowValue" ? { raised: expression(op.error) } : { returned: expression(op.value) };
                const leave = events.filter(e => api.phaseName(e.phase) === "Leave" && exits(e).left);
                assert.equal(leave.length, 1);
                return depart(exits(leave[0]).left, result);
            }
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
        return statement(body.root) ?? { returned: constructing ? get(body.form.value.receiver) : undefined };
    } catch (error) {
        if (error === rangeError) {
            return error;
        }
        throw error;
    }
}
