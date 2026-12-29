import assert from "node:assert/strict";
import { before, test } from "node:test";
import { load, Program, target } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

// The machine row supplies the carrier kind. The fixture needs a type
// with one element argument, without depending on the language catalog.
function storage(program, code, length, element = program.int32) {
    const type = program.list(element);
    const n = value => ({ constant: program.number(value, "uint32") });
    const block = code.machine("allocate", type, [n(length)], code.local(type));
    const loan = () => code.loan([block], type);
    const get = (op, i, mode = "value") => code.machine(op, type, [loan(), n(i)], code.temporary(element, mode));
    return {
        block,
        type,
        loan,
        put: (i, value) => code.machine("put", type, [loan(), n(i), value]),
        read: i => get("read", i, "read"),
        edit: i => get("edit", i, "change"),
        end: i => code.machine("end", type, [loan(), n(i)]),
        take: i => get("take", i),
        free: () => code.machine("free", type, [block]),
        size: () => code.machine("capacity", type, [loan()], code.temporary(program.uint32)),
        slide: (j, i, count) => code.machine("slide", type, [loan(), n(j), n(i), n(count)]),
        transfer: (j, other, i, count) => code.machine("transfer", type, [loan(), n(j), other.loan(), n(i), n(count)]),
    };
}

test("both overlaps move cells, whole-place exchange acts on the lent slot, End makes a hole", () => {
    const p = new Program(),
        c = p.code(),
        a = storage(p, c, 4),
        b = storage(p, c, 3);
    const val = n => ({ constant: p.number(n) }),
        out = c.output(p.int32);
    for (const i of [0, 1, 2]) {
        a.put(i, val(i + 4));
    }
    a.slide(1, 0, 3);
    a.slide(0, 1, 3);
    a.slide(3, 3, 0);
    b.transfer(0, a, 0, 3);
    a.free();
    const old = c.machine("replace", p.int32, [b.edit(1), val(21)], c.temporary(p.int32));
    const changed = c.copy(c.temporary(p.int32), [b.read(1), target(p.int32)]);
    b.end(1);
    b.put(1, val(3));
    const sum = [0, 1, 2]
        .map(b.take)
        .concat(changed)
        .reduce((left, right) => c.compute(c.temporary(p.int32), "Add", [left], [right]), old);
    b.free();
    c.leave(out, sum);
    c.facts({});
    assert.equal(p.value(c.done("ranges", out)), 39);
});

test("empty blocks admit endpoint intervals and release", () => {
    const p = new Program(),
        c = p.code(),
        a = storage(p, c, 0),
        b = storage(p, c, 0);
    const out = c.output(p.uint32),
        size = a.size();
    a.transfer(0, b, 0, 0);
    b.free();
    a.free();
    c.leave(out, size);
    assert.equal(p.value(c.done("empty", out)), 0);
});

test("a raw violation escapes handlers and retains the exact call origin", () => {
    for (const [message, write] of [
        ["Cannot lend an empty slot", a => a.read(1)],
        ["Cannot end an empty slot", a => a.end(1)],
        [
            "Cannot take an empty slot",
            a => {
                a.take(0);
                a.take(0);
            },
        ],
        ["Put would overwrite a live slot", (a, v) => a.put(0, v)],
        ["The slot is outside the block", a => a.take(0xffff_ffff)],
        [
            "The destination range would overwrite a live slot",
            (a, v) => {
                a.put(1, v);
                a.slide(1, 0, 1);
            },
        ],
        ["The source range contains an empty slot", a => a.slide(1, 0, 2)],
        ["The destination range exceeds the block", a => a.slide(0xffff_ffff, 0, 1)],
        ["The source range exceeds the block", a => a.slide(0, 1, 0xffff_ffff)],
        ["Transfer requires two distinct blocks", a => a.transfer(0, a, 0, 0)],
        ["A block with a live slot cannot be retired", a => a.free()],
        [
            "The operation uses a retired block",
            (a, v, c, p) => {
                a.take(0);
                // Supply a second grant to the same raw allocation to exercise the retirement check.
                c.machine("free", a.type, [a.loan()]);
                a.size();
            },
        ],
    ]) {
        const p = new Program(),
            c = p.code(),
            a = storage(p, c, 3),
            v = { constant: p.number(8) };
        a.put(0, v);
        let call;
        c.protect(
            () => {
                write(a, v, c, p);
                call = c.last();
            },
            () => c.end(),
        );
        c.facts({});
        const run = p.evaluate(c.done("bad"));
        assert.equal(run.run(), "escaped: Throw", message);
        assert.equal(run.reason(), message);
        assert.deepEqual(run.trail(), [call]);
    }
});

test("implicit block end refuses a live value and huge capacity consumes the budget before allocation", () => {
    const p = new Program(),
        c = p.code(),
        a = storage(p, c, 1);
    a.put(0, { constant: p.number(1) });
    c.facts({ exits: [[[c.count(), "left", [{ place: [a.block], type: a.type }]]]] });
    const result = p.evaluate(c.done("leak"));
    assert.equal(result.run(), "escaped: Throw");
    assert.equal(result.reason(), "A block with a live slot cannot be retired");
    const q = new Program(),
        d = q.code();
    storage(q, d, 0xffff_ffff);
    assert.equal(q.value(d.done("capacity"), { steps: 100 }), "refused: steps");
});

test("End and Clear run the selected ends once, last list item first", () => {
    const p = new Program(),
        log = new Log(p);
    assert.deepEqual(
        log.events((c, at) => {
            const block = storage(p, c, 1, log.owner),
                list = p.list(log.owner);
            block.put(0, log.make(c, at, 7));
            block.end(0);
            block.free();
            const values = c.items(c.local(list), [log.make(c, at, 3), log.make(c, at, 4)]);
            c.machine("clear", list, [c.loan([values], list)]);
            c.machine("clear", list, [c.loan([values], list)]);
            c.facts({});
        }),
        [7, 4, 3],
    );
});

test("all interior projections refer to the enclosed cell, Open takes the current value", () => {
    const p = new Program(),
        c = p.code(),
        type = p.list(p.int32),
        out = c.output(p.int32);
    const value = n => ({ constant: p.number(n) });
    const box = c.machine("enclose", type, [value(7)], c.local(type));
    const project = op =>
        c.machine(op, type, [c.loan([box], type)], c.temporary(p.int32, op === "inspect" ? "read" : "change"));
    c.writeConstant([project("exclusive"), target(p.int32)], p.number(11));
    c.writeConstant([project("access"), target(p.int32)], p.number(17));
    const data = c.copy(c.temporary(p.int32), [project("inspect"), target(p.int32)]);
    const final = c.machine("open", type, [box], c.temporary(p.int32));
    c.leave(out, c.compute(c.temporary(p.int32), "Add", [data], [final]));
    assert.equal(p.value(c.done("cell", out)), 34);
});

test("atomic addition wraps at each width, updates return the old value, CAS checks the expected bits", () => {
    for (const name of ["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64"]) {
        const p = new Program(),
            c = p.code(),
            type = p.word(p[name]),
            out = c.output(p[name]);
        const val = n => ({ constant: p.number(n, name) });
        const word = c.machine("init", type, [val(3)], c.local(type));
        const act = (op, ...args) => c.machine(op, type, [c.loan([word], type), ...args], c.temporary(p[name]));
        c.machine("store", type, [c.loan([word], type), val(7)]);
        const old = act("exchange", val(-1));
        const before = act("add", val(1));
        act("cas", before, val(5));
        act("cas", val(0), old);
        c.leave(out, act("load"));
        assert.equal(p.value(c.done("word", out)), name.endsWith("64") ? 7n : 7);
    }
});

test("growth resumes the selected clone, then shrink detaches the suffix", () => {
    const p = new Program(),
        list = p.list(p.int32);
    const f = p.code(),
        x = f.input(p.int32, "read"),
        result = f.output(p.int32);
    f.leave(result, f.compute(f.temporary(p.int32), "Add", [x, target(p.int32)], 2));
    const clone = f.done("duplicate", result);
    const c = p.code(),
        out = c.output(p.int32),
        values = c.items(c.local(list), []);
    const n = i => ({ constant: p.number(i, "uint32") });
    const resize = count =>
        c.machine("resize", list, [c.loan([values], list), n(count), { constant: p.number(7) }], -1, clone);
    resize(4);
    resize(2);
    c.leave(out, c.machine("remove", list, [c.loan([values], list), n(1)], c.temporary(p.int32)));
    c.facts({});
    const run = p.evaluate(c.done("resize", out), { lazy: true });
    assert.equal(run.run(), "produced");
    assert.equal(run.value(), 9);
    assert.deepEqual(run.asked, ["instance " + clone]);
});

test("a failed End leaves the slot empty before the handler runs", () => {
    const p = new Program(),
        log = new Log(p);
    const broken = p.record("Broken", { number: p.int32, log: [log.type, "change"] });
    p.cleanup(
        broken,
        [],
        log.closes(broken, code => code.compute(code.temporary(p.int32), "Divide", 1, 0)),
    );
    assert.deepEqual(
        log.events((c, at) => {
            const b = storage(p, c, 1, broken);
            for (const value of [1, 2]) {
                b.put(0, log.make(c, at, value, broken));
                c.protect(
                    () => b.end(0),
                    () => log.note(c, at, -value),
                );
            }
            b.free();
            c.facts({});
        }),
        [1, -1, 2, -2],
    );
});

test("a failing growth clone keeps the previous prefix", () => {
    const p = new Program(),
        list = p.list(p.int32);
    const f = p.code(),
        result = f.output(p.int32);
    f.input(p.int32, "read");
    f.leave(result, f.compute(f.temporary(p.int32), "Divide", 1, 0));
    const clone = f.done("fail", result);
    const c = p.code(),
        out = c.output(p.uint32),
        item = { constant: p.number(7) };
    const values = c.items(c.local(list), [item]);
    c.protect(
        () => c.machine("resize", list, [c.loan([values], list), { constant: p.number(3, "uint32") }, item], -1, clone),
        () => c.leave(out, c.machine("len", list, [c.loan([values], list)], c.temporary(p.uint32))),
    );
    c.writeConstant([out], p.number(99, "uint32"));
    c.end();
    c.facts({});
    assert.equal(p.value(c.done("prefix", out)), 1);
});

test("explicit reversed slice reports order before out-of-bounds", () => {
    for (const [start, end, fault] of [
        [4, 3, "Order"],
        [1, 4, "Bounds"],
    ]) {
        const p = new Program(),
            c = p.code(),
            list = p.list(p.int32),
            values = c.items(c.local(list), []);
        const n = i => ({ constant: p.number(i, "uint32") });
        c.machine("part", list, [c.loan([values], list), n(start), n(end)], c.temporary(list, "read"));
        c.facts({});
        assert.equal(p.value(c.done("interval")), "escaped: " + fault);
    }
});
