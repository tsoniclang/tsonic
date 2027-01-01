import assert from "node:assert/strict";

function machine(api, env, target, values) {
    const kind = api.variantTarget(target);
    assert.equal(kind, "MachineTarget");
    const { action } = target.value.operation.value;
    const [list, item, source] = values;
    switch (action.label ?? action.value.label) {
        case "Part":
            return list;
        case "Append":
            assert.ok(Number.isInteger(item), "remaining suffix width");
            list.items.push(...env.spread(source));
            return;
        case "Push":
            list.items.push(item);
            return;
        case "Len":
            return list.items.length;
        default:
            assert.fail("unknown verified collection operation");
    }
}

function storeRoutes(facts, env, { read, root, taken, write, rows }) {
    return function route(index, way, result) {
        const starts = [];
        for (const [i, start] of facts.starts.rows.entries()) {
            const site = start.site.value;
            if (
                way === "write"
                    ? site.write?.position === index
                    : site.operation?.position === index && site.way?.label === way
            ) {
                starts.push(facts.answers.facts[i].value.route);
            }
        }
        assert.equal(starts.length, 1, "single " + way + " route for " + index);
        let path = facts.routes.rows[starts[0].position];
        let action = path.first;
        const seen = new Set();
        while (action !== null) {
            assert.ok(!seen.has(action.position), "cycle in verified cleanup");
            seen.add(action.position);
            const row = facts.actions.rows[action.position];
            const work = row.work.value;
            action = row.then;
            if (work.step) {
                const release = facts.releases.rows[work.step.position];
                const error = env.end(read(root(release.place)), rows.places.rows[release.place.position].type);
                if (error !== null) {
                    result = error;
                    path = facts.routes.rows[row.failure.value.route.position];
                    action = path.first;
                }
            } else {
                assert.equal(work.write.position, index);
                write(root(work.place), taken(work.value));
            }
        }
        if (result?.raised) {
            assert.ok(path.to.value.error, "failure must escape");
        }
        return result;
    };
}

// Execute proof blocks, including the write action on each actual route.
// A failed end selects another route and can leave its write still pending.
export function verifiedStores(api, code, literal, inputs, env) {
    const { body, facts } = code;
    const rows = body.rows;
    const positions = run => rows.pool.positions.rows.slice(run.first, run.first + run.count);
    const root = place => rows.places.rows[place.position].root.value.position;
    const slots = new Map(positions(body.inputs).map((position, i) => [position, inputs[i]]));
    function read(position) {
        assert.ok(slots.has(position), "uninitialized slot " + position);
        return slots.get(position);
    }
    const taken = value => (api.proofConstant(value) ? literal(value.value) : read(value.value.position));
    const operand = value => (api.proofConstant(value) ? literal(value.value) : read(root(value.value)));
    const args = run => positions(run).map(i => taken(rows.taken.rows[i]));
    function write(position, value) {
        const name = rows.slots.rows[position].name?.text;
        if (name && slots.has(position)) {
            env.install(name);
        }
        if (value?.items && name) {
            value.name = name;
        }
        slots.set(position, value);
    }

    const route = storeRoutes(facts, env, { read, root, taken, write, rows });
    function block(run) {
        for (const index of positions(run)) {
            const op = rows.operations.rows[index].operation.value;
            let result = null;
            if (op.body && op.mark) {
                result = block(op.body);
            } else if (op.test) {
                result = block(env.branch(operand(op.test)) ? op.yes : op.no);
            } else if (op.named) {
                const { items } = read(op.value.position);
                write(op.count.position, items.length);
                for (const i of positions(op.named)) {
                    const part = rows.elements.rows[i];
                    write(part.slot.position, items[part.position]);
                }
            } else if (op.comparison) {
                const error = env.check(operand(op.index), operand(op.length));
                if (error) {
                    return route(index, "failed", error);
                }
            } else if (op.place && op.value) {
                result = route(index, "write", null);
            } else if (op.place && op.result) {
                write(op.result.position, read(root(op.place)));
            } else if (op.elements) {
                write(op.result.position, { items: args(op.elements) });
            } else if (op.target) {
                const values = args(op.inputs);
                const call =
                    api.variantTarget(op.target) === "Instance"
                        ? env.invoke(op.target.value, values)
                        : { returned: machine(api, env, op.target, values) };
                if ("raised" in call) {
                    return route(index, "failed", call);
                }
                if (op.result) {
                    write(op.result.position, call.returned);
                }
            } else if (op.relation) {
                assert.equal(op.relation.label, "less");
                write(op.result.position, operand(op.left) < operand(op.right));
            } else if (op.operator) {
                assert.equal(op.operator.label, "Add");
                write(op.result.position, operand(op.left) + operand(op.right));
            } else if (op.exit) {
                return route(index, "left", { returned: read(op.exit.value.value.position) });
            } else {
                assert.fail("unsupported verified store operation " + index);
            }
            if (result !== null) {
                return result;
            }
        }
        return null;
    }
    return block(body.root);
}
