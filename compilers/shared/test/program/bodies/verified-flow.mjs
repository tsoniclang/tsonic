import assert from "node:assert/strict";

// Runs are slices of two different pools. Never use the body pool to read a
// verified frame. In particular the saved argument and its backing are live
// even when the task is the only visible child at the pause.
export function verifiedFlow(api, code, literal, script) {
    const { body, facts } = code;
    const rows = body.rows;
    const slice = (pool, run) => pool.positions.rows.slice(run.first, run.first + run.count);
    const positions = run => slice(rows.pool, run);
    const frameRows = run => slice(facts.pool, run);
    let slots = new Map(positions(body.inputs).map((p, i) => [p, script.inputs[i]]));
    const mutable = new Map();
    const cursors = new Map();
    const opAt = i => rows.operations.rows[i].operation.value;
    const flags = facts.flags.rows.map(flag => flag.start);
    function apply(changes, snapshot) {
        for (const { flag, value, unless } of changes) {
            if (unless === null || !snapshot[unless.position]) {
                flags[flag.position] = value;
            }
        }
    }
    function read(id) {
        assert.ok(slots.has(id.position), "uninitialized proof slot " + id.position);
        return slots.get(id.position);
    }
    function place(id) {
        const row = rows.places.rows[id.position];
        const root = row.root.value;
        let value = read(mutable.get(root.position) ?? root);
        for (const step of positions(row.steps)) {
            const part = rows.steps.rows[step].value;
            if (part.index) {
                value = value[read(part.index.value)];
                script.log.push("observe " + value);
            } else if (part.position !== undefined) {
                value = value.fields[part.position];
            } else {
                assert.ok(part.type, "expected a dereference");
            }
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
    let closing = null;
    function depart(index, way, result) {
        const at = facts.starts.rows.findIndex(
            start =>
                (way === "install"
                    ? start.site.value.write?.position === index
                    : start.site.value.operation?.position === index && start.site.value.way?.label === way) &&
                (start.closing === null ? null : facts.closings.rows[start.closing.position].point.position) ===
                    closing,
        );
        if (at < 0) {
            return result;
        }
        const answer = facts.answers.facts[at].value;
        assert.ok(answer.route, "impossible executed departure");
        const snapshot = flags.slice();
        const changes = facts.changes.rows.filter(
            change => api.proofStart(change.at) && change.at.value.position === at,
        );
        apply(changes, snapshot);
        let path = facts.routes.rows[answer.route.position];
        let next = path.first;
        const seen = new Set();
        while (next !== null) {
            assert.ok(!seen.has(next.position), "end cycle");
            seen.add(next.position);
            const action = facts.actions.rows[next.position];
            const work = action.work.value;
            if (work.flag) {
                next = snapshot[work.flag.position] ? work.yes : work.no;
                continue;
            }
            const before = frameRows(action.changes).map(i => facts.changes.rows[i]);
            if (work.write) {
                assert.equal(way, "install");
                assert.equal(work.write.position, index);
                apply(before, snapshot);
                next = action.then;
                continue;
            }
            const release = facts.releases.rows[work.step.position];
            const condition = release.when.value.flag;
            if (condition && !snapshot[condition.position]) {
                next = action.then;
                continue;
            }
            apply(before, snapshot);
            const failure = script.end(place(release.place), release.type);
            if (failure) {
                result = failure;
                path = facts.routes.rows[action.failure.value.route.position];
                next = path.first;
            } else {
                next = action.then;
            }
        }
        if (result?.raised) {
            assert.ok(path.to.value.error);
        }
        return result;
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
            if (script.pauseOnOffer && frame.ready !== null) {
                return { close: closeFrame };
            }
            return closeFrame();
            function closeFrame() {
                if (script.request()) {
                    return null;
                }
                const finish = route(frame.close);
                if (finish.waiting) {
                    const waiting = facts.waiting.rows[finish.waiting.position];
                    assert.equal(facts.closings.rows[waiting.closing.position].point.position, index);
                    const protect = opAt(waiting.protect.position);
                    closing = index;
                    const replacement = block(protect.finalizer.body);
                    if (replacement) {
                        return replacement;
                    }
                } else {
                    assert.equal(finish.error, null);
                }
                return { closed: true };
            }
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
        if (!script.ready || script.deferReady) {
            script.log.push("turn");
            slots = saved;
        }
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
            } else if (op.item?.value.at && op.end) {
                const items = read(op.source);
                const position = cursors.get(index) ?? 0;
                if (position === items.length) {
                    cursors.delete(index);
                    script.log.push("exhausted");
                    result = block(op.end);
                    assert.ok(result?.stop !== undefined);
                } else {
                    slots.set(op.item.value.at.position, position);
                    cursors.set(index, position + 1);
                }
            } else if (op.body && op.step) {
                for (;;) {
                    result = block(op.body);
                    if (result?.stop !== undefined) {
                        assert.equal(result.stop, op.mark.position);
                        result = null;
                        break;
                    }
                    if (result) {
                        break;
                    }
                    assert.equal(block(op.step), null);
                }
            } else if (op.body) {
                result = block(op.body);
                if (!result && op.finalizer) {
                    result = block(op.finalizer.body);
                }
                if (!result && script.end && op.mark) {
                    result = depart(index, "completed", null);
                }
            } else if (op.test) {
                result = block(place(op.test.value) ? op.yes : op.no);
            } else if (op.exit) {
                const exit = op.exit.value;
                if (exit.loop) {
                    return { stop: exit.loop.position };
                }
                if (exit.error) {
                    return depart(index, "left", { raised: taken(exit.error) });
                }
                const returned = exit.value === null ? undefined : read(exit.value);
                return script.end ? depart(index, "left", { returned }) : { returned };
            } else if (op.place && op.value) {
                const destination = rows.places.rows[op.place.position];
                const path = positions(destination.steps);
                const value = taken(op.value);
                const loan = mutable.get(destination.root.value.position);
                if (loan) {
                    assert.equal(path.length, 1);
                    assert.ok(rows.steps.rows[path[0]].value.type);
                    slots.set(loan.position, value);
                } else if (path.length === 0) {
                    slots.set(destination.root.value.position, value);
                } else {
                    assert.equal(path.length, 1);
                    const field = rows.steps.rows[path[0]].value.position;
                    assert.ok(Number.isInteger(field));
                    read(destination.root.value).fields[field] = value;
                }
                if (flags.length) {
                    result = depart(index, "install", null);
                }
            } else if (op.result && op.type && api.proofBegin(rows.operations.rows[index].operation)) {
                slots.set(op.result.position, { fields: [] });
            } else if (op.result && op.arms) {
                assert.deepEqual(positions(op.arms), [script.absent.position]);
                const absent = place(op.place) === null;
                script.log.push("absent " + absent);
                slots.set(op.result.position, absent);
            } else if (op.result && op.from && op.to) {
                slots.set(op.result.position, taken(op.value));
            } else if (op.result && op.operand) {
                const input = place(op.operand.value);
                assert.equal(typeof input, "boolean");
                slots.set(op.result.position, !input);
            } else if (op.result && op.access?.access.label === "Mut") {
                const target = rows.places.rows[op.place.position];
                assert.equal(target.steps.count, 0);
                mutable.set(op.result.position, target.root.value);
            } else if (op.result && op.place) {
                slots.set(op.result.position, place(op.place));
                if (flags.length) {
                    result = depart(index, "completed", null);
                }
            } else if (op.target) {
                const args = positions(op.inputs).map(i => taken(rows.taken.rows[i]));
                const type = api.variantTarget(op.target);
                let value;
                if (type === "MachineTarget") {
                    const action = op.target.value.operation.value.action;
                    if (action.label === "Error") {
                        value = args[0];
                    } else {
                        assert.equal(action.value.label, "Len");
                        value = args[0].length;
                    }
                } else if (type === "External") {
                    value = script.external(op.target.value, args);
                } else {
                    assert.equal(type, "Instance");
                    value = script.invoke(op.target.value, args);
                }
                if (op.result !== null) {
                    slots.set(op.result.position, value);
                }
            } else if (op.relation) {
                assert.ok(api.proofConstant(op.right));
                const left = place(op.left.value);
                const right = literal(op.right.value);
                const relation = op.relation.label;
                assert.ok(["equal", "not equal", "greater"].includes(relation));
                const answer = relation === "greater" ? left > right : (left === right) === (relation === "equal");
                if (script.comparisons) {
                    script.log.push(relation + " " + answer);
                }
                slots.set(op.result.position, answer);
            } else if (op.operator) {
                assert.equal(op.policy.label, "Wrapping");
                assert.ok(["Add", "Subtract"].includes(op.operator.label));
                const operand = value => (api.proofConstant(value) ? literal(value.value) : place(value.value));
                const a = operand(op.left),
                    b = operand(op.right);
                slots.set(op.result.position, (op.operator.label === "Add" ? a + b : a - b) | 0);
            } else if (op.comparison) {
                if (!script.check(place(op.index.value), place(op.length.value))) {
                    return { raised: "The index is out of range" };
                }
            } else {
                assert.ok(op.pin, "unknown control fixture operation " + index);
            }
            if (result) {
                return result;
            }
        }
        return null;
    }
    return block(body.root);
}
