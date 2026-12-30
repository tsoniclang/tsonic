import assert from "node:assert/strict";
import { enterRegion, followCleanup } from "./cleanup.mjs";

// Only selected occurrences, events and bindings are visible on this side.
// Use the exact suspended live set instead of keeping the whole activation.
class SelectedFlow {
    constructor(api, body, literal, script) {
        this.api = api;
        this.body = body;
        this.literal = literal;
        this.script = script;
        this.cleanup = api.textCleanup(body);
        this.flags = new Map();
        this.values = new Map(body.signature.parameters.map((ref, i) => [ref.position, script.inputs[i]]));
        if (body.signature.receiver !== null) {
            this.values.set(body.signature.receiver.position, script.receiver);
        }
        this.constructing = api.variantForm(body.form) === "ConstructorBody";
        if (this.constructing) {
            this.values.set(body.form.value.receiver.position, { fields: [] });
        }
        this.closing = null;
        this.rangeError = { raised: "The index is out of range" };
    }

    get(ref) {
        this.api.textBinding(this.body, ref.position);
        assert.ok(this.values.has(ref.position), "absent selected binding " + ref.position);
        return this.values.get(ref.position);
    }

    event(point) {
        const id = point.node.value;
        const node =
            this.api.variantOccurrence(point.node) === "ExpressionRef"
                ? this.api.textExpression(this.body, id)
                : this.api.textStatement(this.body, id);
        const result = node.events[point.phase];
        assert.deepEqual(result.point, point);
        assert.ok(result.reachable);
        return result;
    }

    // A visible departure may cross several cleanup entries. Never hunt
    // through unnamed events for work omitted by the published departure.
    depart(outcome, result) {
        if (!outcome || this.api.variantOutcome(outcome) === "ContinueHere") {
            return result;
        }
        assert.equal(this.api.variantOutcome(outcome), "Path");
        return followCleanup(this.api, this.cleanup, outcome.value.transfer.entry, result, {
            end: work => {
                assert.equal(this.api.variantRoot(work.value.root), "BindingRef");
                return this.script.end(this.get(work.value.root.value), work.type, work.hook);
            },
            flags: this.flags,
        });
    }

    exits(event) {
        const contexts = event.outcomes;
        if (this.api.variantContexts(contexts) === "Outcomes") {
            return contexts.value;
        }
        const matches = contexts.value.filter(row =>
            this.closing === null
                ? row.context.closing.length === 0
                : row.context.closing.some(
                      point =>
                          point.phase === this.closing.phase &&
                          point.node.value.position === this.closing.node.value.position,
                  ),
        );
        assert.equal(matches.length, 1, "ambiguous departure context");
        return matches[0];
    }

    test(use) {
        const result = this.expression(use);
        assert.equal(this.api.phaseName(this.event(use.decision).phase), "Test");
        return result;
    }

    observe(use, value) {
        assert.ok(this.event(use.observe));
        if (use.save !== null) {
            this.values.set(use.save.position, value);
        }
        return value;
    }

    acquire(op, value) {
        if (op.acquire !== null) {
            const at = this.event(op.acquire);
            assert.equal(this.api.phaseName(at.phase), "Acquire");
            const failure = this.depart(this.exits(at).completed, null);
            assert.equal(failure, null, "unexpected failure during acquisition");
        }
        return value;
    }

    expression(use) {
        const node = this.api.textExpression(this.body, use.expression);
        const op = node.kind.value;
        const kind = this.api.variantExpression(node.kind);
        switch (kind) {
            case "Literal":
                return this.literal(op.constant);
            case "Read":
                return this.acquire(op, this.get(op.root.value));
            case "Negate":
                return !this.expression(op.value);
            case "ShortCircuit": {
                const left = this.test(op.left);
                return left === op.decisive ? left : this.expression(op.right);
            }
            case "Compare": {
                const left = this.expression(op.left);
                const right = this.expression(op.right);
                const relation = op.relation.label;
                assert.ok(["equal", "not equal", "greater"].includes(relation));
                const answer =
                    relation === "greater" ? left > right : relation === "equal" ? left === right : left !== right;
                if (this.script.comparisons) {
                    this.script.log.push(relation + " " + answer);
                }
                return answer;
            }
            case "TypeTest": {
                assert.deepEqual(op.types, [this.script.absent]);
                const absent = this.expression(op.value) === null;
                this.script.log.push("absent " + absent);
                return absent;
            }
            case "Scalar": {
                assert.equal(op.operation.policy.label, "Target");
                const operator = op.operation.operator.label;
                assert.ok(["Add", "Subtract"].includes(operator));
                const left = this.expression(op.left),
                    right = this.expression(op.right);
                const value = operator === "Add" ? left + right : left - right;
                assert.equal(value, value | 0, "fixture must not rely on target overflow");
                return value;
            }
            case "Projection": {
                if (this.api.variantPart(op.part) === "ArmValue") {
                    const value = this.expression(op.base);
                    assert.notEqual(value, null);
                    return this.acquire(op, value);
                }
                if (this.api.variantPart(op.part) === "Field") {
                    return this.acquire(op, this.expression(op.base).fields[op.part.value.position]);
                }
                assert.equal(this.api.variantPart(op.part), "Element");
                const list = this.expression(op.base);
                const { selector, bounds } = op.part.value;
                const index = this.expression(selector);
                assert.equal(this.api.phaseName(this.event(bounds).phase), "Check");
                if (!this.script.check(index, list.length)) {
                    assert.equal(this.api.variantOutcome(this.event(bounds).outcomes.value.failed), "Path");
                    throw this.rangeError;
                }
                assert.ok(bounds.phase < use.observe.phase);
                this.script.log.push("observe " + list[index]);
                return this.acquire(op, list[index]);
            }
            case "Call": {
                const args = op.inputs.map(child => this.observe(child, this.expression(child)));
                assert.equal(this.api.phaseName(this.event(op.handoff).phase), "Handoff");
                assert.equal(this.api.phaseName(this.event(op.invoke).phase), "Invoke");
                const targetKind = this.api.variantTarget(op.target.target);
                if (targetKind === "MachineTarget") {
                    assert.equal(op.target.target.value.operation.value.action.label, "Error");
                    return args[0];
                }
                if (targetKind === "External") {
                    return this.script.external(op.target.target.value, args);
                }
                assert.equal(targetKind, "Instance");
                return this.script.invoke(
                    op.target.target.value,
                    args.map((value, i) => (op.inputs[i].save === null ? value : this.get(op.inputs[i].save))),
                );
            }
            case "Wait": {
                const task = this.expression(op.task);
                const wait = op.waiting;
                const [state] = wait.cases;
                assert.equal(wait.cases.length, 1);
                assert.ok(state.deliveries.some(x => this.api.variantDelivery(x) === "ValueDelivery"));
                this.values.set(state.outstanding.position, task);
                assert.deepEqual(wait.point, wait.pending);
                this.script.log.push(this.script.ready ? "ready" : "pending");
                if (!this.script.ready || this.script.deferReady) {
                    const saved = new Map();
                    for (const ref of state.live) {
                        if (this.values.has(ref.position)) {
                            saved.set(ref.position, this.get(ref));
                        }
                    }
                    this.values = saved;
                    this.script.log.push("turn");
                }
                const point = this.script.ready ? wait.ready : wait.resume;
                assert.equal(this.api.phaseName(this.event(point).phase), "Resume");
                const result = this.get(state.outstanding).result;
                this.script.log.push("resume " + result);
                return result;
            }
            default:
                assert.fail("unexpected selected flow expression " + kind);
        }
    }

    request(wait) {
        const [state] = wait.cases;
        assert.equal(wait.cases.length, 1);
        assert.ok(state.deliveries.some(d => this.api.variantDelivery(d) === "RequestDelivery"));
        if (this.script.request()) {
            return null;
        }
        const closed = this.event(wait.point).outcomes.value.closed;
        assert.equal(this.api.variantOutcome(closed), "Path");
        const { arrival, continuation } = closed.value.transfer;
        if (this.api.variantArrival(arrival) === "FinalizeAt") {
            this.closing = wait.point;
            const replacement = this.statement(arrival.value.body);
            if (replacement) {
                return replacement;
            }
            assert.deepEqual(continuation.map(this.api.variantArrival), ["Finish"]);
        } else {
            assert.equal(this.api.variantArrival(arrival), "Finish");
        }
        return { closed: true };
    }

    traverse(op) {
        assert.equal(this.api.variantProtocol(op.protocol), "Elements");
        assert.equal(this.api.variantDeliveryAccess(op.deliver.access), "Lend");
        assert.equal(op.waiting, null);
        const items = this.observe(op.source, this.expression(op.source));
        for (const value of items) {
            assert.equal(this.api.phaseName(this.event(op.request).phase), "Request");
            assert.equal(this.api.phaseName(this.event(op.deliver.point).phase), "Deliver");
            this.script.log.push("observe " + value);
            this.values.set(op.item.position, value);
            const result = this.statement(op.body);
            if (result) {
                return result;
            }
            this.event(op.onContinue);
        }
        this.event(op.request);
        this.event(op.exhausted);
        this.script.log.push("exhausted");
        return null;
    }

    statement(ref) {
        const { kind, events } = this.api.textStatement(this.body, ref);
        const op = kind.value;
        const type = this.api.variantStatement(kind);
        switch (type) {
            case "Sequence":
                enterRegion(this.flags, this.cleanup.regions[op.scope.position]);
                for (const child of op.children) {
                    const result = this.statement(child);
                    if (result) {
                        return result;
                    }
                }
                if (this.script.end) {
                    const outcome = this.exits(this.event(op.fallthrough));
                    return this.depart(outcome.completed ?? outcome.left, null);
                }
                break;
            case "Branch": {
                const branch = this.test(op.test) ? op.yes : op.no;
                return branch === null ? null : this.statement(branch);
            }
            case "Declare": {
                this.values.set(op.binding.position, this.expression(op.initial));
                const outcome = this.exits(this.event(op.complete));
                assert.equal(outcome.replacement, null, "plain initialization cannot replace an owner");
                return this.depart(outcome.completed, null);
            }
            case "Traversal":
                return this.traverse(op);
            case "Update": {
                const destination = this.api.textExpression(this.body, op.place.expression).kind;
                assert.equal(this.api.variantExpression(destination), "Read");
                assert.equal(op.operation.operator.label, "Add");
                assert.equal(op.operation.policy.label, "Target");
                const binding = destination.value.root.value;
                this.event(op.old);
                const prior = this.get(binding);
                const right = this.expression(op.right);
                this.event(op.compute);
                const value = prior + right;
                assert.equal(value, value | 0, "fixture must not rely on target overflow");
                this.event(op.replace);
                assert.equal(this.api.phaseName(this.event(op.install).phase), "Install");
                this.values.set(binding.position, value);
                break;
            }
            case "Store": {
                assert.equal(op.condition, null);
                const target = this.api.textExpression(this.body, op.place.expression).kind;
                const destination = target.value;
                let store;
                if (this.api.variantExpression(target) === "Projection") {
                    assert.equal(this.api.variantPart(destination.part), "Field");
                    const base = this.expression(destination.base);
                    store = value => {
                        base.fields[destination.part.value.position] = value;
                    };
                } else {
                    assert.equal(this.api.variantExpression(target), "Read");
                    store = value => this.values.set(destination.root.value.position, value);
                }
                const value = this.expression(op.value);
                assert.equal(this.api.phaseName(this.event(op.install).phase), "Install");
                store(value);
                break;
            }
            case "ThrowValue":
            case "ReturnValue": {
                const result =
                    type === "ThrowValue"
                        ? { raised: this.expression(op.error) }
                        : { returned: this.expression(op.value) };
                const leave = events.filter(e => this.api.phaseName(e.phase) === "Leave" && this.exits(e).left);
                assert.equal(leave.length, 1);
                return this.depart(this.exits(leave[0]).left, result);
            }
            case "Protected": {
                const result = this.statement(op.body);
                if (result) {
                    return result;
                }
                return this.statement(op.finalizer);
            }
            case "Offer": {
                const value = this.expression(op.value);
                assert.ok(this.event(op.transfer));
                assert.ok(op.transfer.phase < op.waiting.point.phase);
                this.script.log.push("offer " + value);
                if (this.script.pauseOnOffer) {
                    return { close: () => this.request(op.waiting) };
                }
                return this.request(op.waiting);
            }
            case "Loop":
                assert.equal(op.testAfterBody, false);
                assert.equal(op.initial, null);
                assert.equal(op.step, null);
                while (this.test(op.test)) {
                    const result = this.statement(op.body);
                    if (result) {
                        return result;
                    }
                }
                break;
            case "Evaluate":
                this.expression(op.value);
                break;
            default:
                assert.fail("unexpected selected flow statement " + type);
        }
        return null;
    }

    run() {
        try {
            if (this.body.initial !== null) {
                const closed = this.request(this.body.initial);
                if (closed) {
                    return closed;
                }
            }
            return (
                this.statement(this.body.root) ?? {
                    returned: this.constructing ? this.get(this.body.form.value.receiver) : undefined,
                }
            );
        } catch (error) {
            if (error === this.rangeError) {
                return error;
            }
            throw error;
        }
    }
}

export function selectedFlow(api, body, literal, script) {
    return new SelectedFlow(api, body, literal, script).run();
}
