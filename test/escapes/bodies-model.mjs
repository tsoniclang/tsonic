// What a body of bodies.mjs does, written only from RESOURCES.md and parts 0, 8 and 15 of the design. The answer is the list of marks.
//
// A way out of a block is { kind, value, lost, closing }. `lost` has the results that an error has taken the place of. They end where
// the error stops: before the handler or the finalizer of the region, or in the caller.
const next = { kind: "next" };

function ended(marks, owner) {
    if (owner.kind === "K" || owner.kind === "B") marks.push(owner.d);
    return owner.kind === "B" || owner.kind === "task" && !owner.done;
}

class Model {
    constructor(way, flags, mode) {
        this.way = way;
        this.mode = mode;
        this.marks = [];
        this.tasks = [];
        this.kept = null;
        this.left = mode === "sequence" ? 1 + ((way >> flags) & 3) : 0;
    }

    says(flag) { return (this.way >> flag & 1) === 1; }

    // A release has failed on this way out.
    failed(out) { return { kind: "throw", closing: out.closing, lost: [...(out.lost ?? []), ...(out.kind === "return" && out.value ? [out.value] : [])] }; }

    drop(out) {
        for (let at = out; ; ) {
            if (at.kind !== "throw" || !at.lost?.length) return at;
            const [first, ...rest] = at.lost;
            at = { ...at, lost: rest };
            ended(this.marks, first);
        }
    }

    block(steps, owners = []) {
        let out = next;
        for (const step of steps) {
            out = this.step(step, owners);
            if (out.kind !== "next") break;
        }
        while (owners.length !== 0) if (ended(this.marks, owners.pop())) out = this.failed(out);
        return out;
    }

    step([kind, ...rest], owners) {
        const [d, flag] = rest;
        switch (kind) {
            case "own": owners.push({ kind: "K", d }); return next;
            case "failing": owners.push({ kind: "B", d }); return next;
            case "replaced": this.marks.push(d); owners.push({ kind: "K", d: d + 500 }); return next;
            case "task": {
                const task = { kind: "task", done: false };
                this.tasks.push(task);
                owners.push(task);
                return next;
            }
            // While the function waits, every task that it has started comes to its end.
            case "empty": if (this.mode === "task") for (const task of this.tasks) task.done = true; return next;
            case "mark": this.marks.push(d); return next;
            case "yield": this.marks.push(600 + d); this.left -= 1; return this.left === 0 ? { kind: "return", closing: true } : next;
            case "boom": this.marks.push(d); return { kind: "throw" };
            case "maybe": this.marks.push(d); return this.says(flag) ? { kind: "throw" } : next;
            case "store":
                if (this.says(flag)) {
                    const old = this.kept;
                    this.kept = { kind: "K", d };
                    if (old !== null) ended(this.marks, old);
                }
                return next;
            case "return": return { kind: "return", value: this.mode === "sequence" ? null : { kind: flag ? "B" : "K", d } };
            case "throw": case "break": case "continue": return { kind };
            case "if": return this.says(rest[0]) ? this.block(rest[1]) : rest[2] ? this.block(rest[2]) : next;
            case "block": return this.block(rest[0]);
            case "loop": return this.loop(rest[0]);
            case "try": return this.region(...rest);
        }
    }

    loop(body) {
        for (let round = 0; round < 2; round += 1) {
            const out = this.block(body);
            if (out.kind === "break") return next;
            if (out.kind === "return" || out.kind === "throw") return out;
        }
        return next;
    }

    region(body, handler, finalizer) {
        let out = this.drop(this.block(body));
        // Nobody inside catches the error of a sequence that is closed.
        if (handler && out.kind === "throw" && !out.closing) {
            out = this.block(handler);
            if (finalizer) out = this.drop(out);
        }
        if (!finalizer) return out;
        const last = this.block(finalizer);
        if (last.kind === "next") return out;
        const lost = out.kind === "return" && out.value && ended(this.marks, out.value);
        const way = lost ? this.failed(last) : last;
        return out.closing ? { ...way, closing: true } : way;
    }
}

export function trace(body, way, flags, mode) {
    const model = new Model(way, flags, mode);
    let out = next;
    const owners = [{ get kind() { return model.kept?.kind; }, get d() { return model.kept?.d; } }];
    out = model.drop(model.block(body, owners));
    // The caller: `x` is around the call, and a mark follows if nothing has failed.
    let failed = out.kind === "throw";
    if (!failed && mode === "sequence") model.marks.push(88);
    else if (!failed) {
        model.marks.push(88);
        failed = ended(model.marks, out.value);
    }
    model.marks.push(77);
    if (failed) model.marks.push(99);
    return model.marks;
}
