import { random } from "./source.mjs";

export const bits = ["i", "j", "k", "l"];

// Generate source and a small tree for a separate interpreter. Never compute an exit list.
export class Writer {
    constructor(seed, form) {
        const numbers = random(seed);
        this.pick = n => numbers.next().value % n;
        this.form = form;
        this.tick = 0;
    }

    note() {
        const n = ++this.tick;
        return { kind: "note", n, source: "note(" + n + ");" };
    }

    check(wait) {
        const i = this.pick(4),
            bit = bits[i];
        if (!wait) {
            return { kind: "check", i, source: "checked(" + bit + " + 2147483647);" };
        }
        if (this.form === "sequence") {
            const n = ++this.tick;
            return { kind: "yield", n, source: "yield " + n + ";" };
        }
        const use = this.pick(2) ? "const waited" + ++this.tick + " = " : "";
        return { kind: "check", i, source: use + "await gate(" + bit + ");" };
    }

    acquire(name) {
        const n = 300 + this.tick;
        return { kind: "acquire", type: "Job", name, n, source: "let " + name + "=make(" + n + ");" };
    }

    // A branch can take an outer owner. Afterwards no code reads that owner again.
    transfer(available, locals) {
        const fresh = "item" + ++this.tick;
        if (!available.length || this.pick(3) === 0) {
            const dest = this.acquire(fresh);
            available.push(dest);
            locals.add(dest);
            return dest;
        }
        const [from] = available.splice(this.pick(available.length), 1);
        const targets = available.filter(v => v.type === from.type && locals.has(v));
        const replace = targets.length > 0 && this.pick(2) === 0;
        const dest = replace ? targets[this.pick(targets.length)] : { name: fresh, type: from.type };
        if (!replace) {
            available.push(dest);
            locals.add(dest);
        }
        return {
            kind: "move",
            name: dest.name,
            from: from.name,
            source: (replace ? "" : "let ") + dest.name + "=move(" + from.name + ");",
        };
    }

    nested(depth, loop, available) {
        const inner = [...available],
            yes = this.block(depth, loop, inner);
        const no = this.block(depth, loop, []);
        for (let at = available.length - 1; at >= 0; at--) {
            if (!inner.includes(available[at])) {
                available.splice(at, 1);
            }
        }
        const i = this.pick(4);
        return { kind: "branch", i, yes, no, source: "if(" + bits[i] + "===1)" + text(yes) + "else" + text(no) };
    }

    guarded(depth, loop) {
        const body = this.block(depth, loop, []);
        const handler = this.pick(3) ? [this.note(), ...this.block(depth, loop, [])] : null;
        const after = handler && this.pick(2) ? [] : [this.note()];
        if (after.length && this.pick(3) === 0) {
            after.push(this.check(false, []));
        }
        const source =
            "try" +
            text(body) +
            (handler ? "catch(error)" + text(handler) : "") +
            (after.length ? "finally" + text(after) : "");
        return { kind: "guard", body, handler, after, source };
    }

    repeat(depth) {
        const name = "round" + ++this.tick,
            count = 1 + this.pick(2);
        const body = this.block(depth, true, []);
        const source = "for(let " + name + ":int32=0;" + name + "<" + count + ";" + name + "+=1)" + text(body);
        return { kind: "repeat", count, body, source };
    }

    leave(kind) {
        return { kind, source: kind + ";" };
    }

    block(depth, loop, available) {
        const steps = [],
            locals = new Set();
        for (let left = 2 + this.pick(3); left > 0; left--) {
            if (this.form !== "ordinary" && this.pick(3) === 0) {
                steps.push(this.check(true));
            }
            const kind = this.pick(depth === 0 ? 6 : 12);
            if (kind < 1) {
                steps.push(this.note());
            } else if (kind < 3) {
                steps.push(this.check(false, available));
            } else if (kind < 6) {
                steps.push(this.transfer(available, locals));
            } else if (kind < 7) {
                const body = this.block(depth - 1, loop, []);
                steps.push({ kind: "scope", body, source: text(body) });
            } else if (kind < 9) {
                steps.push(this.nested(depth - 1, loop, available));
            } else if (kind < 11) {
                steps.push(this.guarded(depth - 1, loop));
            } else {
                steps.push(this.repeat(depth - 1));
            }
            if (this.pick(12) === 0) {
                const kind = loop ? ["break", "continue", "return"][this.pick(3)] : "return";
                steps.push(this.leave(kind));
                break;
            }
        }
        return steps;
    }
}

export function text(steps) {
    return "{\n" + steps.map(step => step.source).join("\n") + "\n}";
}
