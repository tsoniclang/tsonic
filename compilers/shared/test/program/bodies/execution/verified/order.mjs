import assert from "node:assert/strict";

// Execute the closed operations for the synchronous call fixture. Physical
// row order is not execution order. Follow the recorded block runs.
export function runVerified(code, inputs, calls) {
    const { body, facts } = code;
    const rows = body.rows;
    const positions = run => rows.pool.positions.rows.slice(run.first, run.first + run.count);
    const slots = new Map(positions(body.inputs).map((position, i) => [position, inputs[i]]));
    const root = place => rows.places.rows[place.position].root.value.position;
    function read(position) {
        assert.ok(slots.has(position), "uninitialized slot " + position);
        return slots.get(position);
    }

    function failed(operation, result) {
        const candidates = [];
        for (const [i, start] of facts.starts.rows.entries()) {
            const site = start.site.value;
            if (site.operation?.position === operation && site.way?.label === "failed") {
                candidates.push(facts.answers.facts[i].value.route);
            }
        }
        assert.equal(candidates.length, 1, "one failure start outside a handler");
        let route = facts.routes.rows[candidates[0].position];
        let action = route.first;
        const seen = new Set();
        while (action !== null) {
            assert.ok(!seen.has(action.position), "cyclic end route");
            seen.add(action.position);
            const row = facts.actions.rows[action.position];
            const release = facts.releases.rows[row.work.value.step.position];
            const error = calls.end(read(root(release.place)), rows.places.rows[release.place.position].type);
            if (error === null) {
                action = row.then;
            } else {
                result = error;
                route = facts.routes.rows[row.failure.value.route.position];
                action = route.first;
            }
        }
        assert.ok(route.to.value.error, "failure must escape the caller");
        return result;
    }

    function block(run) {
        for (const index of positions(run)) {
            const op = rows.operations.rows[index].operation.value;
            if (op.body && op.mark) {
                const result = block(op.body);
                if (result) {
                    return result;
                }
            } else if (op.target && op.inputs) {
                const args = positions(op.inputs).map(i => read(rows.taken.rows[i].value.position));
                const result = calls.invoke(op.target.value, args);
                if ("raised" in result) {
                    return failed(index, result);
                }
                slots.set(op.result.position, result.returned);
            } else if (op.place && op.result) {
                slots.set(op.result.position, read(root(op.place)));
            } else if (op.place && op.value) {
                slots.set(root(op.place), read(op.value.value.position));
            } else if (op.exit) {
                return { returned: read(op.exit.value.value.position) };
            } else {
                assert.fail("unsupported call fixture operation " + index);
            }
        }
        return null;
    }
    return block(body.root);
}
