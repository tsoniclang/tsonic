import { arm, element, field, fixed, target } from "../program/build.mjs";
import { Writer } from "../program/writer.mjs";

const integers = ["int32", "uint8", "int16", "uint32", "int64", "uint64"], floats = ["float64", "float32"];
const numbers = [...integers, ...floats];
const width = name => Number(name.match(/\d+/)[0]);
// For each kind of value in the log the fields with its count and its list.
const lists = { int32: [1, 2], uint64: [3, 4], float64: [5, 6] };

// The types and functions that all bodies of a program use.
export class Shared {
    constructor(program) {
        const { int32, uint64, float64, text, absence } = this.program = program;
        this.rows = { int32: program.array(int32, 4096), uint64: program.array(uint64, 512), float64: program.array(float64, 512) };
        this.log = program.record("Log", {
            stop: int32, counted: int32, items: this.rows.int32, longCount: int32, longs: this.rows.uint64, floatCount: int32, floats: this.rows.float64,
        });
        this.owner = program.record("Owner", { number: int32, log: [this.log, "change"] });
        const hook = program.code(), it = hook.input(this.owner, "change");
        this.note(hook, [it, target(this.owner), field(1, this.log), target(this.log)], [it, target(this.owner), field(0, int32)]);
        hook.end();
        program.cleanup(this.owner, [], hook.done("close"));
        this.pair = program.record("Pair", { first: this.owner, second: this.owner });
        program.cleanup(this.pair, [[1, this.owner], [0, this.owner]]);
        this.maybe = program.union(this.owner, absence);
        program.cleanup(this.maybe, [["arm", this.owner]]);
        this.two = program.array(this.owner, 2);
        program.cleanup(this.two, [["elements", this.owner]]);
        this.call = program.callable([int32], int32);
        program.cleanup(this.call);
        this.seen = program.view();
        program.cleanup(this.seen);
        this.point = program.record("Point", { x: int32, y: int32 });
        this.line = program.record("Line", { from: this.point, to: this.point, name: text });
        this.small = program.array(int32, 5);
        this.large = program.array(int32, 40);
        this.choice = program.union(int32, text, absence);
        this.node = program.reference("Node", { value: int32 });
        this.owned = program.delivery(this.owner, this.seen, [this.member(this.owner, 0, 3)]);
        this.edit = program.view();
        this.editors = [[this.owner, 0, 3], [this.point, 1, 7]].map(([type, path, factor]) => {
            const holder = program.record(type === this.owner ? "OwnerRef" : "PointRef", { at: [type, "change"] });
            const delivery = program.delivery(holder, this.edit, [this.member(type, path, factor, holder)]);
            return { type, holder, delivery };
        });
        this.closure = this.owning();
        this.consume = this.consumer();
        this.reads = this.reader();
        this.sight = this.look();
        this.holder = program.record("Holder", { number: int32, seen: [this.point, "read"], count: [int32, "read"] });
        const row = program.aggregate(this.small, [4, -1, 9, 0, 2147483647].map(value => program.number(value)));
        this.known = program.constant("known", this.small, row);
        this.zeros = program.constant("zeros", this.large, program.filled(this.large, { 3: program.number(5), 11: program.number(-8) }));
        const part = values => program.aggregate(this.point, values.map(value => program.number(value)));
        this.shape = program.constant("shape", this.line, program.aggregate(this.line, [part([1, 2]), part([3, 4]), program.textValue("shape")]));
    }

    // Adds a value to its list. It is the place of a value of this type, or an int32 as a constant.
    note(code, log, value, type = "int32") {
        const { program } = this, { int32 } = program, [count, list] = lists[type], at = code.copy(code.local(int32), [...log, field(count, int32)]);
        const place = [...log, field(list, this.rows[type]), element(at, program[type])];
        if (typeof value === "number") code.writeConstant(place, program.number(value));
        else code.write(place, code.copy(code.temporary(program[type]), value));
        code.write([...log, field(count, int32)], code.compute(code.temporary(int32), "Add", [at], 1, { mode: "wrapping" }));
    }
    // The function of a class behind the interface. It can fail after it has changed the object.
    member(type, path, factor, receiver = type) {
        const { program } = this, { int32 } = program, code = program.code(), self = code.input(receiver, "change"), by = code.input(int32), out = code.output(int32);
        const place = [self, target(receiver)];
        if (receiver !== type) place.push(field(0, type), target(type));
        const number = [...place, field(path, int32)];
        if (type === this.owner) this.note(code, [...place, field(1, this.log), target(this.log)], [by]);
        code.write(number, code.compute(code.temporary(int32), "Add", number, [by], { mode: "wrapping" }));
        code.leave(out, code.compute(code.temporary(int32), "Multiply", number, factor));
        return code.done("says", out);
    }
    // An owner in a temporary. Nothing here can fail.
    make(code, log, number) {
        const made = code.begin(code.temporary(this.owner));
        code.writeConstant([made, field(0, this.program.int32)], this.program.number(number));
        code.write([made, field(1, this.log)], code.loan(log, this.log));
        code.complete(made);
        return made;
    }
    // A closure that owns an owner, changes a number that it has copied, and fails if that gets too large.
    owning() {
        const { int32 } = this.program, code = this.program.code(), by = code.input(int32), out = code.output(int32);
        const log = code.captured(this.log, "change"), own = code.captured(this.owner), sum = code.captured(int32);
        code.write([sum], code.compute(code.temporary(int32), "Add", [sum], [by]));
        this.note(code, [log, target(this.log)], [own, field(0, int32)]);
        code.leave(out, code.copy(code.temporary(int32), [sum]));
        return code.doneClosure(out);
    }
    // A function that owns its input. The root scope releases it, also after a failure.
    consumer() {
        const { int32 } = this.program, code = this.program.code(), log = code.input(this.log, "change");
        const own = code.input(this.owner), by = code.input(int32), out = code.output(int32), owns = [{ place: [own], type: this.owner }];
        const sum = code.compute(code.temporary(int32), "Add", [own, field(0, int32)], [by]), first = code.last();
        code.write([out], sum);
        this.note(code, [log, target(this.log)], [out]);
        const end = code.end();
        code.facts({ root: [[first, "failed", owns], [end, "left", owns]] });
        return code.done("consume", out);
    }
    // A function that only reads its inputs.
    reader() {
        const { int32 } = this.program, code = this.program.code(), number = code.input(int32, "read"), row = code.input(this.small, "read");
        const part = code.input(this.point, "read"), out = code.output(int32);
        const sum = code.compute(code.temporary(int32), "BitXor", [number, target(int32)], [row, target(this.small), fixed(this.program.number(0), int32)]);
        code.leave(out, code.compute(code.temporary(int32), "BitXor", [sum], [part, target(this.point), field(1, int32)]));
        return code.done("reads", out);
    }
    // The class `Point` behind an interface that only reads.
    look() {
        const { program } = this, { int32 } = program, view = this.glance = program.view(), code = program.code(), self = code.input(this.point, "read"), out = code.output(int32);
        code.leave(out, code.copy(code.temporary(int32), [self, target(this.point), field(0, int32)]));
        return program.delivery(this.point, view, [code.done("look", out)]);
    }
    // A function without inputs that calls the body with these switches and gives the log. With a handler an error is an event.
    request(name, body, switches, guarded) {
        const { program } = this, { int32 } = program, code = program.code(), out = code.output(this.log), log = code.local(this.log);
        const made = code.begin(code.temporary(this.log));
        for (const at of [0, 1, 3, 5]) code.writeConstant([made, field(at, int32)], program.number(0));
        for (const [type, [, list]] of Object.entries(lists)) code.write([made, field(list, this.rows[type])], code.fill(code.temporary(this.rows[type])));
        code.complete(made);
        code.write([log], made);
        const call = () => {
            const result = code.local(int32), inputs = switches.map(value => ({ constant: program.number(value) }));
            code.write([result], code.call(body, [code.loan([log], this.log), ...inputs], code.temporary(int32)));
            this.note(code, [log], [result]);
        };
        if (guarded) code.protect(call, () => code.writeConstant([log, field(0, int32)], program.number(1)));
        else call();
        code.leave(out, code.move(code.temporary(this.log), [log]));
        return code.done(name, out);
    }
}

// A body with the control and the owners of `Writer`, and with values of every kind that the compiler can compute.
export class Mixed extends Writer {
    constructor(shared, code, seed, callees) {
        super(shared.program, { log: shared.log, task: null }, code, seed);
        this.shared = shared;
        this.callees = callees;
        this.used = new Map();
    }

    one(list) { return list[this.pick(list.length)]; }
    type(name) { return this.program[name] ?? this.shared[name]; }
    count(name) { this.used.set(name, (this.used.get(name) ?? 0) + 1); }
    place() { return [this.log, target(this.shared.log)]; }
    note(value, type) { this.shared.note(this.code, this.place(), value, type); }

    body() {
        const { code, shared, program: { int32 } } = this;
        this.log = code.input(shared.log, "change");
        this.switches = [0, 1, 2, 3].map(() => code.input(int32));
        this.out = code.output(int32);
        this.sink = code.local(int32);
        this.loops = []; this.limit = 0; this.branch = 0; this.finalizers = 0;
        this.values = new Map();
        code.writeConstant([this.sink], this.program.number(0));
        const write = mark => {
            this.exits[mark] = [];
            this.scopes.push({ mark, owners: [], barrier: false });
            for (const name of [...numbers, "text", "point", "line", "small", "large", "choice", "node", "truth"]) {
                this.variable(name);
                if (this.pick(2) === 0) this.variable(name);
            }
            if (this.block(3)) { this.dump(); this.leave(); }
            this.scopes.pop();
        };
        if (this.rooted) write(0);
        else code.scope(write);
        this.known();
        return this;
    }

    // A block sees the variables around it.
    block(depth) {
        const known = new Map([...this.values].map(([name, slots]) => [name, [...slots]])), ends = super.block(depth);
        this.values = known;
        return ends;
    }

    // An interesting number of the type.
    number(name) {
        const constant = value => ({ constant: this.program.number(value, name) });
        if (floats.includes(name)) return constant(this.one([0, -0, 1, -1.5, 0.1, 3e9, 1e300, NaN, Infinity]));
        const signed = !name.startsWith("u"), most = (1n << BigInt(width(name)) - (signed ? 1n : 0n)) - 1n;
        return constant(this.one([0n, 1n, 2n, 3n, 7n, most, most - 1n, signed ? -1n : 5n, signed ? -most - 1n : 6n, 100n]));
    }
    // A place or a constant that an operation can read.
    operand(name) {
        if (this.pick(4) === 0) return this.number(name);
        return name === "int32" && this.pick(3) === 0 ? this.inside() : [this.of(name)];
    }
    // An int32 inside of an object.
    inside() {
        const { program: { int32 }, shared: { point } } = this;
        return this.one([[this.of("point"), field(this.pick(2), int32)], [this.of("line"), field(this.pick(2), point), field(this.pick(2), int32)],
            [this.of("node"), field(0, int32)]]);
    }
    of(name) { return this.one(this.values.get(name)); }
    fresh(name) { return this.code.temporary(this.type(name)); }
    copy(name, place) { return this.code.copy(this.fresh(name), place); }
    keep(name, value) { const slot = this.code.local(this.type(name)); this.code.write([slot], value); return slot; }

    variable(name) {
        const slot = this.keep(name, this.initial(name));
        this.values.set(name, [...this.values.get(name) ?? [], slot]);
    }
    // A temporary with a value of the type. Nothing here can fail.
    initial(name) {
        const { code, program, shared } = this, { int32 } = program;
        if (numbers.includes(name)) return code.compute(this.fresh(name), "Add", this.number(name), this.number(name), { type: name, mode: "wrapping" });
        if (name === "truth") return code.compare(this.fresh(name), "less", this.operand("int32"), this.number("int32"));
        if (name === "small") return code.items(this.fresh(name), [0, 1, 2, 3, 4].map(() => this.number("int32")));
        if (name === "large") return code.fill(this.fresh(name));
        if (name === "choice") return code.widen(this.fresh(name), ...this.one([[int32, this.number("int32")],
            [program.text, { constant: program.textValue("t" + this.pick(3)) }], [program.absence, { constant: program.absent() }]]));
        if (name === "text") return this.copy(name, code.constantPlace(shared.shape, shared.line, field(2, program.text)));
        if (name === "line") return this.copy(name, code.constantPlace(shared.shape, shared.line));
        const made = code.begin(this.fresh(name));
        for (let at = 0; at < (name === "point" ? 2 : 1); at += 1) code.writeConstant([made, field(at, int32)], this.number("int32").constant);
        code.complete(made);
        return made;
    }

    report() {
        this.count("report");
        if (this.pick(3) === 0) this.dump();
        else this.note(this.tick += 1);
    }
    // Every variable of a plain type.
    dump() {
        for (const [name, slots] of this.values) for (const slot of slots) this.dumped(name, slot);
    }
    dumped(name, slot) {
        const { code, shared: { point }, program: { int32 } } = this;
        if (name === "int32") this.note([slot]);
        else if (integers.includes(name)) this.note([this.keep("uint64", code.convert(this.fresh("uint64"), name, "uint64", [slot]))], "uint64");
        else if (floats.includes(name)) this.note([this.keep("float64", code.convert(this.fresh("float64"), name, "float64", [slot]))], "float64");
        else if (name === "truth") code.choose([slot], () => this.note(-5), () => this.note(-6));
        else if (name === "point") for (const at of [0, 1]) this.note([slot, field(at, int32)]);
        else if (name === "line") for (const at of [0, 1]) this.note([slot, field(at, point), field(1 - at, int32)]);
        else if (name === "small" || name === "large") for (const at of [0, 3]) this.note([slot, fixed(this.program.number(at), int32)]);
        else if (name === "node") this.note([slot, field(0, int32)]);
    }

    // `Writer` asks for an operation that can fail. Here it is any statement.
    fail() {
        const statement = this.one([this.arithmetic, this.arithmetic, this.arithmetic, this.update, this.update, this.single, this.conversion, this.comparison, this.comparison,
            this.objects, this.objects, this.loan, this.elements, this.elements, this.union, this.constants, this.texts, this.identity, this.lending, this.lending,
            this.closures, this.views, this.calls, this.consumed, this.owned, this.raises]);
        this.count(statement.name);
        statement.call(this);
    }

    arithmetic() {
        const { code } = this, name = this.one(numbers), whole = !floats.includes(name), checked = this.pick(2) === 0;
        const operator = this.one(["Add", "Subtract", "Multiply", "Divide", "Remainder",
            ...whole ? ["BitAnd", "BitOr", "BitXor", "ShiftLeft", "ShiftRight"] : []]);
        let right = this.operand(name);
        if (operator.startsWith("Shift")) {
            right = this.pick(4) === 0 ? this.operand("uint32") : { constant: this.program.number(this.pick(width(name) + 1), "uint32") };
        }
        const value = code.compute(this.fresh(name), operator, this.operand(name), right, { type: name, mode: checked ? "checked" : "wrapping" });
        this.fails(code.last());
        code.write([this.of(name)], value);
    }
    // The place is borrowed once, read, and written with the result.
    update() {
        const { code, program, shared: { point } } = this, { int32 } = program, number = this.pick(5);
        const at = this.pick(2) ? fixed(program.number(number), int32)
            : element(this.keep("int32", code.compute(this.fresh("int32"), "Subtract", number, 0, { mode: "sure" })), int32);
        const place = this.one([[this.of("int32")], [this.of("point"), field(this.pick(2), int32)],
            [this.of("line"), field(this.pick(2), point), field(1, int32)], [this.of("small"), at]]);
        const held = [code.loan(place, int32), target(int32)], before = this.copy("int32", held), by = this.copy("int32", [this.of("int32")]);
        const value = code.compute(this.fresh("int32"), this.one(["Add", "Subtract", "Multiply"]), [before], [by], { mode: this.pick(2) ? "checked" : "wrapping" });
        this.fails(code.last());
        code.write(held, value);
    }
    single() {
        const { code } = this, name = this.one(numbers), operator = this.one(["Negate", "Positive", ...floats.includes(name) ? [] : ["Complement"]]);
        const value = code.computeOne(this.fresh(name), operator, this.operand(name), name, this.pick(2) ? "checked" : "wrapping");
        this.fails(code.last());
        code.write([this.of(name)], value);
    }
    conversion() {
        const { code } = this, from = this.one(numbers), to = this.one(numbers), whole = !floats.includes(from) && !floats.includes(to);
        const value = code.convert(this.fresh(to), from, to, this.operand(from), whole && this.pick(2) ? "checked" : "wrapping");
        this.fails(code.last());
        code.write([this.of(to)], value);
    }
    comparison() {
        const { code } = this, name = this.one([...numbers, "truth"]), into = [this.of("truth")], equal = ["equal", "not equal"];
        const relation = this.one(name === "truth" ? equal : [...equal, "less", "less or equal", "greater", "greater or equal"]);
        if (this.pick(4) === 0) code.write(into, code.negate(this.fresh("truth"), [this.of("truth")]));
        else if (name === "truth") code.write(into, code.compare(this.fresh("truth"), relation, [this.of("truth")], [this.of("truth")], name));
        else code.write(into, code.compare(this.fresh("truth"), relation, this.operand(name), this.operand(name), name));
    }
    // Copies are independent of the original.
    objects() {
        const { code, shared: { point }, program: { int32 } } = this, part = [this.of("line"), field(this.pick(2), point)];
        code.write(this.pick(2) === 0 ? part : [this.of("point")], this.copy("point", this.pick(2) === 0 ? [this.of("point")] : part));
        code.write([this.of("point"), field(this.pick(2), int32)], this.copy("int32", [this.of("int32")]));
        if (this.pick(3) === 0) code.write([this.of("line")], this.copy("line", [this.of("line")]));
    }
    loan() {
        const { code, shared: { point, line }, program: { int32 } } = this, place = this.pick(3) === 0 ? [this.of("int32")] : this.inside();
        const loan = code.local(int32, "change");
        code.write([loan], code.loan(place, int32));
        code.write([loan, target(int32)], code.compute(this.fresh("int32"), "BitXor", [loan, target(int32)], this.number("int32")));
        const inner = code.lend(code.temporary(int32, "read"), [loan, target(int32)], "read");
        code.write([this.of("int32")], this.copy("int32", [inner, target(int32)]));
        const whole = code.loan([this.of("line")], line);
        code.write([whole, target(line), field(1, point)], this.copy("point", [this.of("point")]));
    }
    elements() {
        const { code, program: { int32, uint32 } } = this, name = this.one(["small", "large"]), length = name === "small" ? 5 : 40;
        const array = this.of(name), at = code.local(uint32);
        if (this.pick(2) === 0) code.write([at], this.copy("uint32", [this.of("uint32")]));
        else code.writeConstant([at], this.program.number(this.pick(length + 1), "uint32"));
        code.bound([at], { constant: this.program.number(length, "uint32") });
        this.fails(code.last());
        code.write([this.of("int32")], this.copy("int32", [array, element(at, int32)]));
        code.write([array, element(at, int32)], this.copy("int32", [this.of("int32")]));
        if (this.pick(3) === 0) code.write([this.of(name)], this.copy(name, [array]));
    }
    union() {
        const { code, program: { int32, text } } = this, slot = this.of("choice"), kind = this.pick(3), is = type => code.testArm(this.fresh("truth"), [slot], type);
        if (kind === 0) code.write([slot], this.initial("choice"));
        else if (kind === 1) code.write([slot], this.copy("choice", [this.of("choice")]));
        code.choose([is(int32)], () => {
            code.write([this.of("int32")], this.copy("int32", [slot, arm(int32)]));
            code.write([slot, arm(int32)], code.compute(this.fresh("int32"), "BitXor", [slot, arm(int32)], 5));
        }, () => code.choose([is(text)], () => code.write([this.of("text")], this.copy("text", [slot, arm(text)])), () => this.note(-7)));
    }
    constants() {
        const { code, program: { int32, uint32 }, shared } = this, large = this.pick(2) === 0, at = code.local(uint32);
        code.writeConstant([at], this.program.number(this.pick(large ? 40 : 5), "uint32"));
        const [constant, type] = large ? [shared.zeros, shared.large] : [shared.known, shared.small];
        const loan = code.lend(code.temporary(int32, "read"), code.constantPlace(constant, type, element(at, int32)), "read");
        code.write([this.of("int32")], this.copy("int32", [loan, target(int32)]));
        if (this.pick(2) === 0) code.write([this.of("large")], this.copy("large", code.constantPlace(shared.zeros, shared.large)));
        code.write([this.of("point")], this.copy("point", code.constantPlace(shared.shape, shared.line, field(1, shared.point))));
    }
    texts() {
        const { code } = this;
        code.writeConstant([this.of("text")], this.program.textValue(this.one(["", "a", "\u{1f600}"])));
        const relation = this.one(["equal", "not equal"]);
        code.write([this.of("truth")], code.compare(this.fresh("truth"), relation, [this.of("text")], [this.of("text")], "text"));
    }
    // Loans for reading, of variables and of constants.
    lending() {
        const { code, program, shared } = this, { int32 } = program, { point, small, holder } = shared, parts = values => values.map(value => program.number(value));
        const lend = (name, constant) => this.pick(2) === 0 ? { constant } : code.lend(code.temporary(this.type(name), "read"), [this.of(name)], "read");
        const give = (place, value) => typeof value === "number" ? code.write(place, value) : code.writeConstant(place, value.constant);
        const shape = program.aggregate(point, parts([this.pick(9), 5])), row = program.aggregate(small, parts([6, 5, 4, 3, 2]));
        const kind = this.pick(3);
        if (kind === 0) {
            const inputs = [lend("int32", program.number(this.pick(99))), lend("small", row), lend("point", shape)];
            this.note([this.keep("int32", code.call(shared.reads, inputs, this.fresh("int32")))]);
        } else if (kind === 1) {
            const loan = code.local(point, "read"), made = code.begin(code.temporary(holder));
            give([loan], lend("point", shape));
            code.writeConstant([made, field(0, int32)], program.number(1));
            give([made, field(1, point)], lend("point", shape));
            give([made, field(2, int32)], lend("int32", program.number(8)));
            code.complete(made);
            const kept = code.local(holder);
            code.write([kept], made);
            this.note([loan, target(point), field(1, int32)]);
            this.note([kept, field(1, point), target(point), field(0, int32)]);
            this.note([kept, field(2, int32), target(int32)]);
        } else {
            const loan = code.temporary(point, "read");
            if (this.pick(2) === 0) code.writeConstant([loan], shape);
            else code.lend(loan, [this.of("point")], "read");
            const seen = code.show(code.temporary(shared.glance, "read"), shared.sight, loan, "read");
            this.note([this.keep("int32", code.callMember(0, [seen], this.fresh("int32")))]);
        }
    }
    identity() {
        const { code, shared: { node } } = this;
        const [left, right] = [0, 1].map(() => code.lend(code.temporary(node, "read"), [this.of("node")], "read"));
        const relation = this.one(["equal", "not equal"]);
        code.write([this.of("truth")], code.compare(this.fresh("truth"), relation, [left, target(node)], [right, target(node)], "identity"));
    }

    // A closure that changes a variable of this body.
    closures() {
        const { code, program: { int32 }, shared } = this, inside = this.program.code(), by = inside.input(int32), out = inside.output(int32);
        const log = inside.captured(shared.log, "change"), slot = inside.captured(int32, "change"), place = [slot, target(int32)];
        const operator = this.one(["Add", "Subtract", "Multiply"]), checked = this.pick(2) === 0;
        inside.write(place, inside.compute(inside.temporary(int32), operator, place, [by], { mode: checked ? "checked" : "wrapping" }));
        shared.note(inside, [log, target(shared.log)], place);
        inside.leave(out, inside.copy(inside.temporary(int32), place));
        const body = inside.doneClosure(out), changed = this.of("int32"), held = code.local(shared.call);
        code.write([held], code.close(this.fresh("call"), body, [[code.loan(this.place(), shared.log), this.place()], [code.loan([changed], int32), [changed]]]));
        for (let count = 1 + this.pick(2); count > 0; count -= 1) {
            const value = code.callValue(held, [this.copy("int32", [this.of("int32")])], this.fresh("int32"));
            this.fails(code.last());
            code.write([this.sink], value);
        }
    }
    // The owners that are there on every path.
    certain() { return this.scopes.flatMap(scope => scope.owners).filter(owner => owner.flag === undefined); }
    views() {
        const { code, shared } = this, owners = this.certain().filter(owner => owner.type === shared.owner);
        const owned = owners.length > 0 && this.pick(2) === 0;
        const { type, holder, delivery } = shared.editors[owned ? 0 : 1];
        const loan = code.loan([owned ? this.one(owners).slot : this.of("point")], type);
        const seen = code.through(shared.edit, holder, delivery, loan);
        const value = code.callMember(0, [seen, this.number("int32")], this.fresh("int32"));
        this.fails(code.last());
        code.write([this.sink], value);
    }
    calls() {
        if (this.callees.length === 0) return;
        const { code, shared } = this, loan = code.loan(this.place(), shared.log);
        const inputs = this.switches.map(slot => this.pick(2) === 0 ? this.copy("int32", [slot]) : { constant: this.program.number(this.pick(2)) });
        const value = code.call(this.one(this.callees), [loan, ...inputs], this.fresh("int32"));
        this.fails(code.last());
        code.write([this.of("int32")], value);
    }
    raises() {
        const { code } = this, type = this.failure ??= this.program.failure(), which = this.switches[this.pick(4)];
        if (this.pick(3) > 0) return;
        code.choose([code.compare(this.fresh("truth"), "equal", [which], 1)], () => {
            code.raise(code.builtIn("error", type, [{ constant: this.program.textValue("raised") }], code.temporary(type)));
            this.exit(code.last(), "left", this.handler());
            this.open.add(code.last());
        });
    }

    acquire() {
        const { code, shared } = this, name = this.one(["owner", "owner", "pair", "maybe", "two", "call", "seen"]), type = shared[name], slot = code.local(type);
        this.count("own " + name);
        code.write([slot], this.acquired(name, code.temporary(type)));
        this.here().owners.push({ slot, type });
    }
    acquired(name, into) {
        const { code, shared, program } = this, log = this.place(), make = () => shared.make(code, log, 300 + (this.tick += 1));
        if (name === "owner") return make();
        if (name === "two") return code.items(into, [make(), make()]);
        if (name === "seen") return code.show(into, shared.owned, make(), "value");
        if (name === "maybe") return this.pick(3) === 0 ? code.widen(into, program.absence, { constant: program.absent() }) : code.widen(into, shared.owner, make());
        if (name === "pair") {
            code.begin(into);
            for (const at of [0, 1]) code.write([into, field(at, shared.owner)], make());
            code.complete(into);
            return into;
        }
        const own = this.keep("owner", make()), number = [this.of("int32")];
        return code.close(into, shared.closure, [[code.loan(log, shared.log), log], [code.move(code.temporary(shared.owner), [own]), [own]],
            [this.copy("int32", number), number]]);
    }
    // Gives an owner to a function.
    consumed() {
        const { code, shared } = this, owners = this.movable().filter(([, owner]) => owner.type === shared.owner);
        if (owners.length === 0) return;
        const [scope, owner] = this.one(owners), loan = code.loan(this.place(), shared.log), value = code.move(code.temporary(shared.owner), [owner.slot]);
        scope.owners.splice(scope.owners.indexOf(owner), 1);
        const by = this.pick(2) === 0 ? { constant: this.program.number(1) } : this.copy("int32", [this.of("int32")]);
        const result = code.call(shared.consume, [loan, value, by], this.fresh("int32"));
        this.fails(code.last());
        code.write([this.sink], result);
    }
    // Uses an owner in its place.
    owned() {
        const { code, shared, program: { int32 } } = this, owners = this.certain();
        if (owners.length === 0) return;
        const { slot, type } = this.one(owners), number = [slot, field(0, int32)];
        if (type === shared.owner) code.write(number, code.compute(this.fresh("int32"), "Add", number, 1000, { mode: "wrapping" }));
        else if (type === shared.pair) this.note([slot, field(this.pick(2), shared.owner), field(0, int32)]);
        else if (type === shared.two) this.note([slot, fixed(this.program.number(this.pick(2)), shared.owner), field(0, int32)]);
        else if (type === shared.maybe) {
            code.choose([code.testArm(this.fresh("truth"), [slot], shared.owner)], () => this.note([slot, arm(shared.owner), field(0, int32)]));
        } else {
            const value = type === shared.call ? code.callValue(slot, [this.number("int32")], this.fresh("int32"))
                : code.callMember(0, [code.loan([slot], type), this.number("int32")], this.fresh("int32"));
            this.fails(code.last());
            code.write([this.sink], value);
        }
    }
}
