import assert from "node:assert/strict";
import { followCleanup } from "./cleanup.mjs";

function storeExpressions(api, body, literal, env, { binding, read, follow }) {
    return function expression(use) {
        const { kind, events } = api.textExpression(body, use.expression);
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
                    const result = env.invoke(target.value, args);
                    if ("raised" in result) {
                        const failure = events[op.invoke.phase].outcomes.value.failed;
                        assert.equal(api.variantOutcome(failure), "Path");
                        throw follow(failure.value.transfer.entry, result);
                    }
                    return result.returned;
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
    };
}

// Follow children, events and projected cleanup, never operation positions.
export function selectedStores(api, body, literal, inputs, env) {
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
        return followCleanup(api, cleanup, key, result, {
            end: work => env.end(read(binding(work.value.root)), work.type, work.hook),
            pending: pending === null ? null : { ...pending, write },
        });
    }

    const expression = storeExpressions(api, body, literal, env, { binding, read, follow });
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
                const delivery = op.delivery;
                if (delivery !== null) {
                    const value = read(delivery.staged);
                    bindings.delete(delivery.staged.position);
                    write(delivery.binding, value);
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
    try {
        return statement(body.root);
    } catch (error) {
        if (error?.raised !== undefined) {
            return error;
        }
        throw error;
    }
}
