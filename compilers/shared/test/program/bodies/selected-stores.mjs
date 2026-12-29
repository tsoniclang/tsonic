import assert from "node:assert/strict";

// Follow children, events and projected cleanup, never operation positions.
export function selectedStores(api, body, names, literal, inputs, env) {
    const cleanup = api.textCleanup(body);
    const bindings = new Map(body.signature.parameters.map((ref, i) => [ref.position, inputs[i]]));
    function binding(root) {
        assert.equal(api.variantRoot(root), "BindingRef");
        return root.value;
    }
    function read(ref) {
        assert.ok(bindings.has(ref.position), "uninitialized binding " + ref.position);
        return bindings.get(ref.position);
    }
    function write(ref, value) {
        const { name } = api.textBinding(body, ref.position);
        if (name && bindings.has(ref.position)) {
            env.install(name);
        }
        if (value?.items && name) {
            value.name = name;
        }
        bindings.set(ref.position, value);
    }

    function follow(key, result, pending = null) {
        const visited = new Set();
        entries: for (;;) {
            assert.ok(!visited.has(key.position), "cycle in selected cleanup");
            visited.add(key.position);
            const entry = cleanup.entries[key.position];
            const start = api.variantStart(entry.start);
            assert.ok(start === "StepRef" || start === "NoWork", start);
            let ref = start === "StepRef" ? entry.start.value : null;
            const seen = new Set();
            while (ref !== null) {
                const id = ref.plan.position + "/" + ref.position;
                assert.ok(!seen.has(id), "cycle in selected plan");
                seen.add(id);
                const step = cleanup.generals[ref.plan.position].steps[ref.position].value;
                const kind = api.variantWork(step.work);
                const work = step.work.value;
                if (kind === "EndValue") {
                    const error = env.end(read(binding(work.value.root)));
                    if (error) {
                        result = error;
                        key = step.failure.entry;
                        continue entries;
                    }
                } else {
                    assert.equal(kind, "Install");
                    assert.ok(pending, "install without a pending store");
                    assert.deepEqual(work.entry, pending.key);
                    const install = cleanup.entries[work.entry.position].install;
                    assert.deepEqual(binding(install.destination.root), pending.destination);
                    assert.deepEqual(install.at, pending.at);
                    write(pending.destination, pending.value);
                    pending = null;
                }
                ref = step.success;
            }
            if (api.variantSuccess(entry.success) === "Arrive") {
                assert.equal(pending, null, "store did not install");
                return result;
            }
            key = entry.success.value;
        }
    }

    function expression(use) {
        const { kind } = api.textExpression(body, use.expression);
        const op = kind.value;
        const variant = api.variantExpression(kind);
        switch (variant) {
            case "Read":
                return read(binding(op.root));
            case "Literal":
                return literal(op.constant);
            case "Conditional":
                return expression(env.branch(expression(op.test)) ? op.yes : op.no);
            case "Compare":
                assert.equal(op.relation.label, "less");
                return expression(op.left) < expression(op.right);
            case "Scalar":
                assert.equal(op.operation.operator.label, "Add");
                return expression(op.left) + expression(op.right);
            case "Projection":
                assert.equal(api.variantPart(op.part), "ArmValue");
                return expression(op.base);
            case "Construct": {
                const list = { items: [] };
                for (const part of op.parts) {
                    const form = api.variantConstruction(part);
                    if (form === "Initializer") {
                        list.items.push(expression(part.value.value));
                    } else {
                        assert.equal(form, "AppendRange");
                        list.items.push(...env.spread(expression(part.value.source)));
                    }
                }
                return list;
            }
            case "Call": {
                const target = op.target.target;
                const args = op.inputs.map(expression);
                const type = api.variantTarget(target);
                if (type === "Instance") {
                    return env.invoke(names[target.value.position], args);
                }
                assert.equal(type, "MachineTarget");
                const { action } = target.value.operation.value;
                if (action.label === "Part") {
                    return args[0];
                }
                assert.equal(action.value.label, "Len");
                return args[0].items.length;
            }
            default:
                assert.fail("unexpected store expression " + variant);
        }
    }

    function statement(ref) {
        const { kind, events } = api.textStatement(body, ref);
        const op = kind.value;
        const variant = api.variantStatement(kind);
        switch (variant) {
            case "Sequence":
                for (const child of op.children) {
                    const result = statement(child);
                    if (result) {
                        return result;
                    }
                }
                break;
            case "Declare":
                write(op.binding, expression(op.initial));
                break;
            case "Destructure": {
                const { items } = expression(op.source);
                assert.ok(op.count, "missing count result for the default and required element");
                write(op.count, items.length);
                for (const part of op.parts) {
                    if (part.binding !== null) {
                        write(part.binding, items[part.field]);
                    }
                }
                break;
            }
            case "PatternCheck": {
                const error = env.check(op.index, expression(op.limit));
                if (error) {
                    const failure = events[op.check.phase].outcomes.value.failed;
                    assert.equal(api.variantOutcome(failure), "Path");
                    return follow(failure.value.transfer.entry, error);
                }
                break;
            }
            case "Store": {
                const place = api.textExpression(body, op.place.expression);
                assert.equal(api.variantExpression(place.kind), "Read");
                const destination = binding(place.kind.value.root);
                const value = expression(op.value);
                const key = events[op.replace.phase].outcomes.value.replacement;
                return follow(key, null, { key, destination, value, at: op.install });
            }
            case "ReturnValue": {
                const returned = expression(op.value);
                const paths = events.map(e => e.outcomes.value.left).filter(Boolean);
                assert.equal(paths.length, 1);
                assert.equal(api.variantOutcome(paths[0]), "Path");
                return follow(paths[0].value.transfer.entry, { returned });
            }
            default:
                assert.fail("unexpected store statement " + variant);
        }
        return null;
    }
    return statement(body.root);
}
