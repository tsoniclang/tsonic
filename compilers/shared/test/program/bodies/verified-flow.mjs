import assert from "node:assert/strict";

// Runs are slices of two different pools. Never use the body pool to read a
// verified frame. In particular the saved argument and its backing are live
// even when the task is the only visible child at the pause.
export function verifiedFlow(api, code, names, literal, script) {
    const { body, facts } = code;
    const rows = body.rows;
    const slice = (pool, run) => pool.positions.rows.slice(run.first, run.first + run.count);
    const positions = run => slice(rows.pool, run);
    const frameRows = run => slice(facts.pool, run);
    let slots = new Map(positions(body.inputs).map((p, i) => [p, script.inputs[i]]));
    const opAt = i => rows.operations.rows[i].operation.value;
    function read(id) {
        assert.ok(slots.has(id.position), "uninitialized proof slot " + id.position);
        return slots.get(id.position);
    }
    function place(id) {
        const row = rows.places.rows[id.position];
        let value = read(row.root.value);
        for (const step of positions(row.steps)) {
            const index = rows.steps.rows[step].value.index;
            value = value[read(index.value)];
            script.log.push("observe " + value);
        }
        return value;
    }
    const taken = x => (api.proofConstant(x) ? literal(x.value) : read(x.value));
    const frames = new Map(facts.frames.rows.map(frame => [frame.point.position, frame]));
    function route(start) {
        const answer = facts.answers.facts[start.position].value;
        const path = facts.routes.rows[answer.route.position];
        assert.equal(path.first, null, "unexpected cleanup in flow route");
        return path.to.value;
    }
    function pause(index, op) {
        const frame = frames.get(index);
        const deliveries = frameRows(frame.deliveries).map(i => facts.deliveries.rows[i]);
        if (frame.outstanding === null) {
            assert.equal(deliveries[0].kind.label, "Request");
            if (frame.ready !== null) {
                assert.ok(api.proofConstant(op.value));
                script.log.push("offer " + taken(op.value));
            }
            if (script.request()) return null;
            const finish = route(frame.close);
            if (finish.waiting) {
                const waiting = facts.waiting.rows[finish.waiting.position];
                assert.equal(facts.closings.rows[waiting.closing.position].point.position, index);
                const protect = opAt(waiting.protect.position);
                assert.equal(block(protect.finalizer.body), null);
            } else assert.equal(finish.error, null);
            return { closed: true };
        }
        const task = taken(op.task);
        assert.equal(read(frame.outstanding), task);
        const saved = new Map([[frame.outstanding.position, task]]);
        for (const i of frameRows(frame.live)) {
            const live = facts.live.rows[i];
            const root = rows.places.rows[live.place.position].root.value;
            saved.set(root.position, read(root));
        }
        script.log.push(script.ready ? "ready" : "pending");
        // Even immediate task completion has a scheduling turn.
        script.log.push("turn");
        slots = saved;
        const delivery = deliveries.find(x => x.kind.label === "Value");
        const target = route(delivery.start);
        resume = { position: target.operation.position, result: op.result };
        slots.set(op.result.position, read(frame.outstanding).result);
        return null;
    }
    let resume = null;
    function block(run) {
        for (const index of positions(run)) {
            if (resume !== null) {
                assert.equal(index, resume.position, "proof did not resume after the wait");
                script.log.push("resume " + read(resume.result));
                resume = null;
            }
            const op = opAt(index);
            let result = null;
            if (frames.has(index)) {
                result = pause(index, op);
            } else if (op.body && op.step) {
                for (;;) {
                    result = block(op.body);
                    if (result?.stop !== undefined) {
                        assert.equal(result.stop, op.mark.position);
                        result = null;
                        break;
                    }
                    if (result) break;
                    assert.equal(block(op.step), null);
                }
            } else if (op.body) {
                result = block(op.body);
                if (!result && op.finalizer) result = block(op.finalizer.body);
            } else if (op.test) {
                result = block(place(op.test.value) ? op.yes : op.no);
            } else if (op.exit) {
                const exit = op.exit.value;
                if (exit.loop) return { stop: exit.loop.position };
                return { returned: exit.value === null ? undefined : read(exit.value) };
            } else if (op.place && op.value) {
                const id = rows.places.rows[op.place.position].root.value;
                slots.set(id.position, taken(op.value));
            } else if (op.result && op.place) {
                slots.set(op.result.position, place(op.place));
            } else if (op.target) {
                const args = positions(op.inputs).map(i => taken(rows.taken.rows[i]));
                const type = api.variantTarget(op.target);
                let value;
                if (type === "MachineTarget") {
                    assert.equal(op.target.value.operation.value.action.value.label, "Len");
                    value = args[0].length;
                } else {
                    assert.equal(type, "Instance");
                    value = script.invoke(names[op.target.value.position], args);
                }
                if (op.result !== null) slots.set(op.result.position, value);
            } else if (op.comparison) {
                if (!script.check(place(op.index.value), place(op.length.value)))
                    return { raised: "The index is out of range" };
            } else assert.ok(op.pin, "unknown control fixture operation " + index);
            if (result) return result;
        }
        return null;
    }
    return block(body.root);
}
