import assert from "node:assert/strict";

// Runs are slices of two different pools. Never use the body pool to read a
// verified frame. In particular the saved argument and its backing are live
// even when the task is the only visible child at the pause.
class VerifiedFlow {
    constructor(api, { body, facts }, literal, script) {
        this.api = api;
        this.facts = facts;
        this.rows = body.rows;
        this.literal = literal;
        this.script = script;
        this.slots = new Map(this.positions(body.inputs).map((p, i) => [p, script.inputs[i]]));
        this.mutable = new Map();
        this.cursors = new Map();
        this.flags = facts.flags.rows.map(flag => flag.start);
        this.frames = new Map(facts.frames.rows.map(frame => [frame.point.position, frame]));
        this.closing = null;
        this.resume = null;
    }

    slice(pool, run) {
        return pool.positions.rows.slice(run.first, run.first + run.count);
    }

    positions(run) {
        return this.slice(this.rows.pool, run);
    }

    frameRows(run) {
        return this.slice(this.facts.pool, run);
    }

    opAt(i) {
        return this.rows.operations.rows[i].operation.value;
    }

    apply(changes, snapshot) {
        for (const { flag, value, unless } of changes) {
            if (unless === null || !snapshot[unless.position]) {
                this.flags[flag.position] = value;
            }
        }
    }

    read(id) {
        assert.ok(this.slots.has(id.position), "uninitialized proof slot " + id.position);
        return this.slots.get(id.position);
    }

    place(id) {
        const row = this.rows.places.rows[id.position];
        const root = row.root.value;
        let value = this.read(this.mutable.get(root.position) ?? root);
        for (const step of this.positions(row.steps)) {
            const part = this.rows.steps.rows[step].value;
            if (part.index) {
                value = value[this.read(part.index.value)];
                this.script.log.push("observe " + value);
            } else if (part.position !== undefined) {
                value = value.fields[part.position];
            } else {
                assert.ok(part.type, "expected a dereference");
            }
        }
        return value;
    }

    taken(x) {
        return this.api.proofConstant(x) ? this.literal(x.value) : this.read(x.value);
    }

    route(start) {
        const answer = this.facts.answers.facts[start.position].value;
        const path = this.facts.routes.rows[answer.route.position];
        assert.equal(path.first, null, "unexpected cleanup in flow route");
        return path.to.value;
    }

    depart(index, way, result) {
        const at = this.facts.starts.rows.findIndex(
            start =>
                (way === "install"
                    ? start.site.value.write?.position === index
                    : start.site.value.operation?.position === index && start.site.value.way?.label === way) &&
                (start.closing === null ? null : this.facts.closings.rows[start.closing.position].point.position) ===
                    this.closing,
        );
        if (at < 0) {
            return result;
        }
        const answer = this.facts.answers.facts[at].value;
        assert.ok(answer.route, "impossible executed departure");
        const snapshot = this.flags.slice();
        const changes = this.facts.changes.rows.filter(
            change => this.api.proofStart(change.at) && change.at.value.position === at,
        );
        this.apply(changes, snapshot);
        let path = this.facts.routes.rows[answer.route.position];
        let next = path.first;
        const seen = new Set();
        while (next !== null) {
            assert.ok(!seen.has(next.position), "end cycle");
            seen.add(next.position);
            const action = this.facts.actions.rows[next.position];
            const work = action.work.value;
            if (work.flag) {
                next = snapshot[work.flag.position] ? work.yes : work.no;
                continue;
            }
            const before = this.frameRows(action.changes).map(i => this.facts.changes.rows[i]);
            if (work.write) {
                assert.equal(way, "install");
                assert.equal(work.write.position, index);
                this.apply(before, snapshot);
                next = action.then;
                continue;
            }
            const release = this.facts.releases.rows[work.step.position];
            const condition = release.when.value.flag;
            if (condition && !snapshot[condition.position]) {
                next = action.then;
                continue;
            }
            this.apply(before, snapshot);
            const failure = this.script.end(
                this.place(release.place),
                this.rows.places.rows[release.place.position].type,
            );
            if (failure) {
                result = failure;
                path = this.facts.routes.rows[action.failure.value.route.position];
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

    pause(index, op) {
        const frame = this.frames.get(index);
        const deliveries = this.frameRows(frame.deliveries).map(i => this.facts.deliveries.rows[i]);
        if (frame.outstanding === null) {
            assert.equal(deliveries[0].kind.label, "Request");
            if (frame.ready !== null) {
                assert.ok(this.api.proofConstant(op.value));
                this.script.log.push("offer " + this.taken(op.value));
            }
            const closeFrame = () => {
                if (this.script.request()) {
                    return null;
                }
                const finish = this.route(frame.close);
                if (finish.waiting) {
                    const waiting = this.facts.waiting.rows[finish.waiting.position];
                    assert.equal(this.facts.closings.rows[waiting.closing.position].point.position, index);
                    const protect = this.opAt(waiting.protect.position);
                    this.closing = index;
                    const replacement = this.block(protect.finalizer.body);
                    if (replacement) {
                        return replacement;
                    }
                } else {
                    assert.equal(finish.error, null);
                }
                return { closed: true };
            };
            if (this.script.pauseOnOffer && frame.ready !== null) {
                return { close: closeFrame };
            }
            return closeFrame();
        }
        const task = this.taken(op.task);
        assert.equal(this.read(frame.outstanding), task);
        const saved = new Map([[frame.outstanding.position, task]]);
        for (const i of this.frameRows(frame.live)) {
            const live = this.facts.live.rows[i];
            const root = this.rows.places.rows[live.place.position].root.value;
            saved.set(root.position, this.read(root));
        }
        this.script.log.push(this.script.ready ? "ready" : "pending");
        if (!this.script.ready || this.script.deferReady) {
            this.script.log.push("turn");
            this.slots = saved;
        }
        const delivery = deliveries.find(x => x.kind.label === "Value");
        const target = this.route(delivery.start);
        this.resume = { position: target.operation.position, result: op.result };
        this.slots.set(op.result.position, this.read(frame.outstanding).result);
        return null;
    }

    store(index, op) {
        const destination = this.rows.places.rows[op.place.position];
        const path = this.positions(destination.steps);
        const value = this.taken(op.value);
        const loan = this.mutable.get(destination.root.value.position);
        if (loan) {
            assert.equal(path.length, 1);
            assert.ok(this.rows.steps.rows[path[0]].value.type);
            this.slots.set(loan.position, value);
        } else if (path.length === 0) {
            this.slots.set(destination.root.value.position, value);
        } else {
            assert.equal(path.length, 1);
            const field = this.rows.steps.rows[path[0]].value.position;
            assert.ok(Number.isInteger(field));
            this.read(destination.root.value).fields[field] = value;
        }

        return this.flags.length ? this.depart(index, "install", null) : null;
    }

    invoke(op) {
        const args = this.positions(op.inputs).map(i => this.taken(this.rows.taken.rows[i]));
        const type = this.api.variantTarget(op.target);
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
            value = this.script.external(op.target.value, args);
        } else {
            assert.equal(type, "Instance");
            value = this.script.invoke(op.target.value, args);
        }
        if (op.result !== null) {
            this.slots.set(op.result.position, value);
        }
    }

    block(run) {
        for (const index of this.positions(run)) {
            if (this.resume !== null) {
                assert.equal(index, this.resume.position, "proof did not resume after the wait");
                this.script.log.push("resume " + this.read(this.resume.result));
                this.resume = null;
            }
            const op = this.opAt(index);
            let result = null;
            if (this.frames.has(index)) {
                result = this.pause(index, op);
            } else if (op.item?.value.at && op.end) {
                const items = this.read(op.source);
                const position = this.cursors.get(index) ?? 0;
                if (position === items.length) {
                    this.cursors.delete(index);
                    this.script.log.push("exhausted");
                    result = this.block(op.end);
                    assert.ok(result?.stop !== undefined);
                } else {
                    this.slots.set(op.item.value.at.position, position);
                    this.cursors.set(index, position + 1);
                }
            } else if (op.body && op.step) {
                for (;;) {
                    result = this.block(op.body);
                    if (result?.stop !== undefined) {
                        assert.equal(result.stop, op.mark.position);
                        result = null;
                        break;
                    }
                    if (result) {
                        break;
                    }
                    assert.equal(this.block(op.step), null);
                }
            } else if (op.body) {
                result = this.block(op.body);
                if (!result && op.finalizer) {
                    result = this.block(op.finalizer.body);
                }
                if (!result && this.script.end && op.mark) {
                    result = this.depart(index, "completed", null);
                }
            } else if (op.test) {
                result = this.block(this.place(op.test.value) ? op.yes : op.no);
            } else if (op.exit) {
                const exit = op.exit.value;
                if (exit.loop) {
                    return { stop: exit.loop.position };
                }
                if (exit.error) {
                    return this.depart(index, "left", { raised: this.taken(exit.error) });
                }
                const returned = exit.value === null ? undefined : this.read(exit.value);
                return this.script.end ? this.depart(index, "left", { returned }) : { returned };
            } else if (op.place && op.value) {
                result = this.store(index, op);
            } else if (op.result && op.type && this.api.proofBegin(this.rows.operations.rows[index].operation)) {
                this.slots.set(op.result.position, { fields: [] });
            } else if (op.result && op.arms) {
                assert.deepEqual(this.positions(op.arms), [this.script.absent.position]);
                const absent = this.place(op.place) === null;
                this.script.log.push("absent " + absent);
                this.slots.set(op.result.position, absent);
            } else if (op.result && op.from && op.to) {
                this.slots.set(op.result.position, this.taken(op.value));
            } else if (op.result && op.operand) {
                const input = this.place(op.operand.value);
                assert.equal(typeof input, "boolean");
                this.slots.set(op.result.position, !input);
            } else if (op.result && op.access?.access.label === "Mut") {
                const target = this.rows.places.rows[op.place.position];
                assert.equal(target.steps.count, 0);
                this.mutable.set(op.result.position, target.root.value);
            } else if (op.result && op.place) {
                this.slots.set(op.result.position, this.place(op.place));
                if (this.flags.length) {
                    result = this.depart(index, "completed", null);
                }
            } else if (op.target) {
                this.invoke(op);
            } else if (op.relation) {
                assert.ok(this.api.proofConstant(op.right));
                const left = this.place(op.left.value);
                const right = this.literal(op.right.value);
                const relation = op.relation.label;
                assert.ok(["equal", "not equal", "greater"].includes(relation));
                const answer = relation === "greater" ? left > right : (left === right) === (relation === "equal");
                if (this.script.comparisons) {
                    this.script.log.push(relation + " " + answer);
                }
                this.slots.set(op.result.position, answer);
            } else if (op.operator) {
                assert.equal(op.policy.label, "Target");
                assert.ok(["Add", "Subtract"].includes(op.operator.label));
                const operand = value =>
                    this.api.proofConstant(value) ? this.literal(value.value) : this.place(value.value);
                const a = operand(op.left),
                    b = operand(op.right);
                const value = op.operator.label === "Add" ? a + b : a - b;
                assert.equal(value, value | 0, "fixture must not rely on target overflow");
                this.slots.set(op.result.position, value);
            } else if (op.comparison) {
                if (!this.script.check(this.place(op.index.value), this.place(op.length.value))) {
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
}

export function verifiedFlow(api, code, literal, script) {
    return new VerifiedFlow(api, code, literal, script).block(code.body.root);
}
