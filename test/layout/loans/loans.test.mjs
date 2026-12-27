import assert from "node:assert/strict";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { before, test } from "node:test";
import { element, field, load, Program, target } from "../../program/build.mjs";

const folder = resolve(".temp/loans");
before(async () => {
    await load();
    await mkdir(folder + "/runtime", { recursive: true });
    await cp("dist/runtime", folder + "/runtime", { recursive: true, filter: path => !path.endsWith(".ts") });
    await writeFile(folder + "/package.json", '{ "type": "module" }');
});

// The same numbers in every run.
function* random(seed) { for (let state = seed >>> 0; ;) { state = Math.imul(state ^ state >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0; yield (state ^ state >>> 13) >>> 0; } }

// In the interpreter every loan is an address: a container and a key. The slots of a call are a container too.
const read = ([container, key]) => container[key];
const store = ([container, key], value) => { container[key] = structuredClone(value); };
function follow(slots, [root, ...steps]) {
    let at = [slots, root];
    for (const [kind, position] of steps) {
        if (kind === "target") at = read(at);
        else at = [read(at), kind === "field" ? position : slots[position]];
    }
    return at;
}

// Random functions that pass loans on, return them, write through them and replace what they refer to.
class Loans {
    constructor(seed) {
        const source = random(seed);
        this.pick = count => source.next().value % count;
        this.program = new Program();
        const { int32 } = this.program;
        this.int32 = int32;
        this.pixel = this.program.record("Pixel", { red: int32, blue: int32 });
        this.line = this.program.record("Line", { from: this.pixel, to: this.pixel });
        this.row = this.program.array(int32, 2);
        this.grid = this.program.array(this.pixel, 2);
        this.cursor = this.program.record("Cursor", { count: int32, at: [this.pixel, "change"] });
        this.parts = new Map([[int32, []], [this.pixel, [["field", 0, int32], ["field", 1, int32]]],
            [this.line, [["field", 0, this.pixel], ["field", 1, this.pixel]]], [this.row, [["element", 0, int32], ["element", 1, int32]]],
            [this.grid, [["element", 0, this.pixel], ["element", 1, this.pixel]]]]);
        this.functions = [];
        this.seen = this.program.view();
        this.counts = {};
    }

    // Steps from a type to another one, or null.
    path(from, to, code) {
        if (from === to && (to !== this.pixel || this.pick(4))) return [];
        const ways = this.parts.get(from).map(([kind, position, type]) => {
            const rest = type === to ? [] : this.path(type, to, code);
            return rest === null ? null : [kind === "field" ? field(position, type) : element(code.indexes[position], type), ...rest];
        }).filter(way => way !== null);
        if (ways.length === 0) return from === to ? [] : null;
        return ways[this.pick(ways.length)];
    }

    // A function while it is written, with its steps for the interpreter. A closure has captures as well, each { type, lent }.
    start(types, values, captures = []) {
        const code = this.program.code();
        code.steps = [];
        code.captures = captures.map(({ type, lent }) => code.captured(type, lent ? "change" : "value"));
        code.given = types.map(type => code.input(type, values ? "value" : "change"));
        code.roots = types.map((type, at) => ({ type, place: values ? [code.given[at]] : [code.given[at], target(type)] }));
        captures.forEach(({ type, lent }, at) => code.roots.push({ type, place: lent ? [code.captures[at], target(type)] : [code.captures[at]] }));
        code.value = code.input(this.int32);
        code.given.push(code.value);
        code.indexes = [0, 1].map(number => {
            const slot = code.local(this.int32);
            code.writeConstant([slot], this.program.number(number));
            code.steps.push(slots => { slots[slot] = number; });
            return slot;
        });
        if (values) code.roots = code.roots.map(({ type, place }) => {
            const slot = code.move(code.local(type), place);
            code.steps.push(slots => { slots[slot] = read(follow(slots, place)); });
            return { type, place: [slot] };
        });
        return code;
    }

    // A place of this type in one of the roots, or null.
    place(code, type, roots) {
        const found = roots.map(root => [root, this.path(root.type, type, code)]).filter(([, path]) => path !== null);
        if (found.length === 0) return null;
        const [root, path] = found[this.pick(found.length)];
        return { root, place: [...root.place, ...path] };
    }

    // A new loan in a temporary. Sometimes a function returns it.
    loan(code, type, roots, slot = code.temporary(type, "change")) {
        const ways = this.functions.filter(row => row.result === type && row.types.length === 1 && this.place(code, row.types[0], roots) !== null);
        if (ways.length !== 0 && this.pick(3) === 0) {
            const way = ways[this.pick(ways.length)], from = this.loan(code, way.types[0], roots);
            this.invoke(code, way, [from.slot], slot);
            return { root: from.root, slot };
        }
        const { root, place } = this.place(code, type, roots);
        code.lend(slot, place);
        code.steps.push(slots => { slots[slot] = follow(slots, place); });
        return { root, slot };
    }

    number(code) {
        const value = this.pick(1000), slot = code.compute(code.temporary(this.int32), "Add", [code.value], value);
        code.steps.push(slots => { slots[slot] = slots[code.value] + value; });
        return slot;
    }

    invoke(code, called, loans, result = -1) {
        const value = this.number(code), way = this.pick(3), inputs = [...loans, value];
        this.count(way === 0 && called.type !== undefined ? "value" : "direct");
        if (way === 0 && called.type !== undefined) code.callConstant(this.program.functionValue(called.type, called.id), inputs, result);
        else code.call(called.id, inputs, result);
        code.steps.push(slots => { const back = called.run([...loans.map(slot => slots[slot]), slots[value]]); if (result >= 0) slots[result] = back; });
    }
    count(name) { this.counts[name] = (this.counts[name] ?? 0) + 1; }

    // Calls a function with loans of different roots, because loans for change cannot overlap.
    call(code) {
        const ways = this.functions.filter(row => row.result === undefined);
        if (ways.length === 0) return;
        const called = ways[this.pick(ways.length)], loans = [];
        let roots = code.roots;
        for (const type of called.types) {
            if (this.place(code, type, roots) === null) return;
            const { slot, root } = this.loan(code, type, roots);
            roots = roots.filter(other => other !== root);
            loans.push(slot);
        }
        this.invoke(code, called, loans);
    }

    // The object behind the interface holds a loan of the pixel or line.
    show(code) {
        const { concrete, holder, delivery, run } = this.shown[this.pick(this.shown.length)];
        if (this.place(code, concrete, code.roots) === null) return;
        const { slot } = this.loan(code, concrete, code.roots), value = this.number(code);
        code.callMember(0, [code.through(this.seen, holder, delivery, slot), value]);
        code.steps.push(slots => run([slots[slot], slots[value]]));
        this.count("member");
    }

    // Writes through a place that begins at a loan or a value.
    change(code, roots) {
        const types = [this.int32, this.int32, this.pixel, this.line], type = types[this.pick(types.length)], to = this.place(code, type, roots);
        if (to === null) return;
        const from = type === this.int32 ? null : this.place(code, type, code.roots);
        let value;
        if (from === null) {
            if (type !== this.int32) return;
            value = this.number(code);
            if (this.pick(3) === 0) return this.update(code, to.place, value);
        } else {
            value = code.copy(code.temporary(type), from.place);
            code.steps.push(slots => { slots[value] = structuredClone(read(follow(slots, from.place))); });
        }
        code.write(to.place, value);
        code.steps.push(slots => store(follow(slots, to.place), slots[value]));
        this.count(type === this.int32 ? "number" : "object");
    }

    // The place is borrowed once, read, and written with the sum.
    update(code, place, value) {
        const loan = code.loan(place, this.int32), held = [loan, target(this.int32)], before = code.copy(code.temporary(this.int32), held);
        const sum = code.compute(code.temporary(this.int32), "Add", [before], [value], { mode: "wrapping" });
        code.write(held, sum);
        code.steps.push(slots => store(follow(slots, place), read(follow(slots, place)) + slots[value] | 0));
        this.count("update");
    }

    // A loan in a named slot, or in an object, that is used more than once.
    keep(code) {
        const inside = this.pick(2) === 0, type = inside || this.pick(2) ? this.pixel : this.int32;
        if (this.place(code, type, code.roots) === null) return;
        if (!inside) {
            const kept = code.local(type, "change"), other = this.loan(code, type, code.roots, kept);
            for (let count = 0; count < 2; count += 1) this.change(code, [{ type, place: [other.slot, target(type)] }]);
            return this.count("kept");
        }
        const { slot } = this.loan(code, type, code.roots), made = code.local(this.cursor), value = this.number(code);
        code.begin(made);
        code.write([made, field(0, this.int32)], value);
        code.write([made, field(1, type)], slot);
        code.complete(made);
        code.steps.push(slots => { slots[made] = [slots[value], slots[slot]]; });
        for (let count = 0; count < 2; count += 1) this.change(code, [{ type, place: [made, field(1, type), target(type)] }]);
        this.count("field");
    }

    // What a closure takes: a new loan of a place, the loan of a variable, or a copy. The result has the root that is lent, if there is one.
    capture(code, roots) {
        const types = [this.int32, this.int32, this.pixel, this.line, this.row, this.grid], type = types[this.pick(types.length)], kind = this.pick(3);
        const found = this.place(code, type, roots);
        if (found === null) return null;
        if (kind === 0) {
            const from = code.copy(code.temporary(type), found.place);
            code.steps.push(slots => { slots[from] = structuredClone(read(follow(slots, found.place))); });
            this.count("copied");
            return { type, from, place: found.place };
        }
        let { root, place } = found;
        if (kind === 1) {
            // The loan is in a variable first. The closure takes it, or a loan of what it refers to.
            const kept = code.local(type, "change");
            root = this.loan(code, type, roots, kept).root;
            place = [kept, target(type)];
            if (this.pick(2)) {
                const from = code.move(code.temporary(type, "change"), [kept]);
                code.steps.push(slots => { slots[from] = slots[kept]; });
                this.count("taken");
                return { type, lent: root, from, place: [kept] };
            }
        }
        const from = code.loan(place, type);
        code.steps.push(slots => { slots[from] = follow(slots, place); });
        this.count("lent");
        return { type, lent: root, from, place };
    }

    // The index variables can change after a closure has used them for its place.
    turn(code) {
        const slot = code.indexes[this.pick(2)], number = this.pick(2);
        code.writeConstant([slot], this.program.number(number));
        code.steps.push(slots => { slots[slot] = number; });
    }

    // Builds a closure and calls it, with changes in between of everything that it does not hold.
    closure(code, depth) {
        const captures = [], all = code.roots;
        for (let count = 1 + this.pick(3); count > 0; count -= 1) {
            const taken = this.capture(code, code.roots);
            if (taken === null) continue;
            captures.push(taken);
            if (taken.lent) code.roots = code.roots.filter(root => root !== taken.lent);
        }
        const types = this.pick(2) ? [] : [[this.pixel, this.line, this.int32][this.pick(3)]], body = this.start(types, false, captures);
        this.body(body, 1 + this.pick(3), depth + 1);
        let out = -1;
        const result = captures.length !== 0 && this.pick(3) === 0 ? this.int32 : undefined;
        if (result !== undefined) {
            out = body.output(result, "change");
            // Only what the closure holds can leave it.
            const held = body.roots.filter(({ place }) => body.captures.includes(place[0]));
            body.answer = this.loan(body, result, held).slot;
            body.leave(out, body.answer);
        }
        const content = out < 0 ? "value" : "change", id = body.doneClosure(out, content);
        const type = this.program.callable([...types.map(type => [type, "change"]), this.int32], result ?? this.program.nothing, content);
        const named = code.close(code.local(type), id, captures.map(({ from, place }) => [from, place]));
        // The closure keeps its slots, because the captures have to stay from one call to the next.
        code.steps.push(slots => {
            const own = [];
            captures.forEach(({ from }, at) => { own[body.captures[at]] = slots[from]; });
            slots[named] = own;
        });
        for (let count = 1 + this.pick(3); count > 0; count -= 1) {
            if (this.pick(2)) this.turn(code);
            if (code.roots.length !== 0) this.change(code, code.roots);
            const loans = [];
            if (types.length !== 0) {
                if (code.roots.length === 0 || this.place(code, types[0], code.roots) === null) break;
                loans.push(this.loan(code, types[0], code.roots).slot);
            }
            const value = this.number(code), back = out < 0 ? -1 : code.temporary(result, "change");
            code.callValue(named, [...loans, value], back);
            code.steps.push(slots => {
                const own = slots[named];
                [...loans, value].forEach((slot, at) => { own[body.given[at]] = slots[slot]; });
                for (const step of body.steps) step(own);
                if (out >= 0) slots[back] = own[body.answer];
            });
            this.count(depth === 0 ? "closure" : "inner");
            if (out >= 0) { this.change(code, [{ type: result, place: [back, target(result)] }]); this.count("found"); }
        }
        code.roots = all;
    }

    body(code, length, depth = 0) {
        for (let count = 0; count < length; count += 1) {
            const kind = this.pick(8);
            if (kind > 5) {
                if (depth < 3) this.closure(code, depth);
                continue;
            }
            if (kind < 2) this.change(code, code.roots);
            else if (kind < 4) this.call(code);
            else if (kind === 4) this.keep(code);
            else if (this.shown) this.show(code);
        }
    }

    add(name, types, result) {
        const { program } = this, code = this.start(types, false);
        this.body(code, 1 + this.pick(3));
        let out = -1;
        if (result !== undefined) {
            out = code.output(result, "change");
            code.answer = this.loan(code, result, code.roots).slot;
            code.leave(out, code.answer);
        }
        const id = code.done(name, out, result ?? program.nothing, out < 0 ? "value" : "change");
        const run = inputs => {
            const slots = [];
            code.given.forEach((slot, at) => { slots[slot] = inputs[at]; });
            for (const step of code.steps) step(slots);
            return out < 0 ? undefined : slots[code.answer];
        };
        const type = this.pick(2) ? undefined
            : program.callable([...types.map(type => [type, "change"]), this.int32], result ?? program.nothing, out < 0 ? "value" : "change");
        const row = { id, types, result, run, type };
        this.functions.push(row);
        return row;
    }

    // Functions that call each other, two classes with an interface, and `main`, which owns all values.
    write() {
        const { int32, pixel, line, row, grid } = this, all = [int32, pixel, line, row, grid], any = list => list[this.pick(list.length)];
        for (let count = 0; count < 5; count += 1) this.add("f" + count, [any(all), any(all)].slice(this.pick(2)));
        for (let count = 0; count < 2; count += 1) this.add("find" + count, [any([line, row, grid])], int32);
        this.add("choose", [any([line, grid])], pixel);
        this.shown = [pixel, line].map(concrete => {
            const { id, run } = this.add("act", [concrete]);
            const holder = this.program.record(concrete === pixel ? "PixelRef" : "LineRef", { at: [concrete, "change"] });
            const member = this.program.code(), it = member.input(holder, "change"), by = member.input(int32);
            member.call(id, [member.loan([it, target(holder), field(0, concrete), target(concrete)], concrete), by]);
            return { concrete, holder, run, delivery: this.program.delivery(holder, this.seen, [member.done("change")]) };
        });
        for (let count = 0; count < 3; count += 1) this.add("g" + count, [any(all), any(all)].slice(this.pick(2)));
        const types = [int32, pixel, line, row, grid], code = this.start(types, true);
        this.body(code, 12);
        const whole = this.program.record("Whole", Object.fromEntries(["number", "pixel", "line", "row", "grid"].map((name, at) => [name, types[at]])));
        const made = code.local(whole), out = code.output(whole);
        code.begin(made);
        code.roots.forEach(({ type, place }, at) => code.write([made, field(at, type)], code.move(code.temporary(type), place)));
        code.complete(made);
        code.leave(out, code.move(code.temporary(whole), [made]));
        code.done("main", out);
        this.run = inputs => {
            const slots = [...inputs];
            for (const step of code.steps) step(slots);
            return code.roots.map(({ place }) => slots[place[0]]);
        };
    }
}

const start = [1, [2, 3], [[4, 5], [6, 7]], [8, 9], [[10, 11], [12, 13]]];
const pixel = ([red, blue]) => ({ red, blue }), line = ([from, to]) => ({ from: pixel(from), to: pixel(to) });
const shown = ([number, one, two, row, grid]) => [number, pixel(one), line(two), row, grid.map(pixel)];

test("random functions on loans do what an interpreter with addresses does", async () => {
    const counts = {}, texts = [];
    for (let seed = 1; seed <= 200; seed += 1) {
        const loans = new Loans(seed);
        loans.write();
        const text = loans.program.print(), path = folder + "/case" + seed + ".mjs";
        await writeFile(path, text);
        const { main } = await import(path + "?" + process.pid), result = main(...shown(structuredClone(start)), 1);
        assert.deepEqual(Object.values(result), shown(loans.run([...structuredClone(start), 1])), "seed " + seed);
        for (const [name, count] of Object.entries(loans.counts)) counts[name] = (counts[name] ?? 0) + count;
        texts.push(text);
    }
    // Every form has to occur, or the test proves nothing.
    for (const name of ["number", "object", "direct", "value", "member", "kept", "field", "closure", "inner", "found", "lent", "taken", "copied"]) assert.ok(counts[name] > 50, name + " " + counts[name]);
    const whole = texts.join("");
    for (const form of [/key_out\[0\] = /, / = keys\[0\]/, /at_key: /, /const \$\d+ = \[\$/,
        /act\w*\((\$\d+)\.at, \1\.at_key, /, /(\$\d+)\.change\(\1\.value, /]) assert.match(whole, form);
    assert.doesNotMatch(whole, /this\.key = key;/);
});
