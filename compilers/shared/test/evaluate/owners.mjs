import { failure, returned, types } from "../verify/bodies.mjs";
import { element, field, Program, target } from "./build.mjs";

// The bodies of test/verify/bodies.mjs as programs that run. Type 0 is an int32. Each object of another type has its number, and
// the hook of a type that has to be released writes it down. The numbers go up in the order in which the objects are made.
const list = place => (typeof place === "number" ? [place] : place);
const owns = type => types[type].duty === "release";
const most = 2 ** 31 - 1,
    room = 20000,
    slope = 1_000_000;
// The constant of a `set`: a test is true for zero.
const constantOf = row => (row.id % 3 === 0 ? 0 : 1);

export class TooLong extends Error {}
class Failure extends Error {}
// `slot` is the one that a return names, or null.
class Left extends Error {
    constructor(kind, mark, slot = null) {
        super(kind);
        Object.assign(this, { kind, mark, slot });
    }
}

// What runs with real objects. This is the reference: an object is { type, number, fields, order }, and `order` is there while
// it is built. `draws` are the numbers that the calls give.
export class Model {
    constructor() {
        this.events = [];
        this.made = [];
    }

    make(type) {
        if (type === 0) {
            return this.draw();
        }
        if (type === failure) {
            return { type };
        }
        const value = { type, number: this.made.length + 1, fields: [] };
        this.made.push(value);
        this.events.push(slope + value.number);
        for (const inner of types[type].fields) {
            value.fields.push(this.make(inner));
        }
        return value;
    }
    draw() {
        if (this.position === this.draws.length) {
            throw new TooLong();
        }
        return this.draws[this.position++];
    }
    release(value) {
        if (typeof value === "number" || types[value.type].duty === "nothing") {
            return;
        }
        const plain = types[value.type].duty === "plain",
            indexes = value.fields.map((_, at) => at);
        const inside = order => {
            for (const at of [...order].reverse()) {
                if (value.fields[at] !== null) {
                    this.release(value.fields[at]);
                }
            }
        };
        if (value.order !== undefined && (plain || value.fields.includes(null))) {
            value.partial = true;
            return inside(value.order);
        }
        if (plain) {
            return;
        }
        this.events.push(value.number);
        inside(indexes);
    }

    // The caller of the body: it makes the inputs, and releases the result.
    start(body, draws) {
        Object.assign(this, { body, draws, position: 0, steps: 0 });
        this.slots = body.slots.map(() => null);
        this.order = [];
        let given = null;
        body.slots.forEach(({ kind, type }, slot) => {
            if (kind === "input") {
                this.slots[slot] = this.make(type);
            }
        });
        try {
            this.enter(0, () => this.run(body.operations));
        } catch (signal) {
            if (signal instanceof Failure) {
                this.events.push(-1);
            } else if (!(signal instanceof Left)) {
                throw signal;
            } else {
                given = signal.slot;
            }
        }
        if (given !== null && this.slots[given] !== null) {
            this.release(this.slots[given]);
        }
    }
    at([slot, ...fields]) {
        return fields.reduce((value, at) => value.fields[at], this.slots[slot]);
    }
    put([slot, ...fields], value) {
        if (fields.length === 0) {
            this.slots[slot] = value;
            this.order = this.order.filter(other => other !== slot);
            if (value !== null && this.body.slots[slot].kind === "temporary") {
                this.order.push(slot);
            }
            return;
        }
        const parent = this.at([slot, ...fields.slice(0, -1)]),
            last = fields.at(-1);
        if (parent.order !== undefined && value !== null && parent.fields[last] === null) {
            parent.order.push(last);
        }
        parent.fields[last] = value;
    }
    take(slot) {
        const value = this.slots[slot];
        if (value === null) {
            throw new Error("Slot " + slot + " is empty");
        }
        this.put([slot], null);
        return value;
    }

    // Temporaries from the last one that was filled, then the names from the last one.
    enter(mark, run) {
        const { slots } = this.body,
            mine = slot => (slots[slot].scope ?? 0) === mark;
        slots.forEach(({ kind }, slot) => {
            if (mine(slot) && kind !== "input") {
                this.put([slot], kind === "error" ? this.make(failure) : null);
            }
        });
        const end = given => {
            const names = slots
                .map((_, slot) => slot)
                .filter(slot => slots[slot].kind !== "temporary")
                .reverse();
            for (const slot of [...[...this.order].reverse(), ...names]) {
                if (!mine(slot) || this.slots[slot] === null || slots[slot].kind === "loan" || slot === given) {
                    continue;
                }
                this.release(this.take(slot));
            }
        };
        try {
            run();
        } catch (signal) {
            if (!(signal instanceof TooLong)) {
                end(signal.slot ?? null);
            }
            throw signal;
        }
        end(null);
    }
    run(block) {
        for (const row of block) {
            if (this.steps++ > 1000 || this.events.length > room / 8) {
                throw new TooLong();
            }
            this[row.kind](row);
        }
    }
    store(place, value) {
        const old = this.at(place);
        if (old !== null) {
            this.release(old);
        }
        this.put(place, value);
    }

    copy(row) {
        this.put([row.to], this.at(list(row.from)));
    }
    move(row) {
        const value = this.at(list(row.from));
        this.put(list(row.from), null);
        this.put([row.to], value);
    }
    lend() {}
    write(row) {
        this.store(list(row.to), this.take(row.value));
    }
    set(row) {
        this.store(list(row.to), constantOf(row));
    }
    begin(row) {
        const { type } = this.body.slots[row.to],
            value = { type, number: this.made.length + 1, fields: types[type].fields.map(() => null), order: [] };
        this.made.push(value);
        this.events.push(slope + value.number);
        this.put([row.to], value);
    }
    complete(row) {
        delete this.slots[row.to].order;
    }
    arithmetic(row) {
        const left = this.slots[row.left],
            right = this.slots[row.right];
        if (row.divide && right === 0) {
            throw new Failure();
        }
        const value = row.divide ? left / right : left + right;
        this.put([row.to], value | 0);
    }
    // The other function fails if it gets zero. It releases its inputs in any case, and has made its result before.
    call(row) {
        const inputs = (row.inputs ?? []).map(slot => this.take(slot)),
            end = () => {
                for (const value of inputs.reverse()) {
                    this.release(value);
                }
            };
        if (row.instance === 1 && this.draw() === 0) {
            end();
            throw new Failure();
        }
        const value = (row.to ?? null) === null ? null : this.make(this.body.slots[row.to].type);
        end();
        if (value !== null) {
            this.put([row.to], value);
        }
    }
    scope(row) {
        this.enter(row.mark, () => this.run(row.body));
    }
    choose(row) {
        this.run(this.slots[row.test] === 0 ? row.yes : row.no);
    }
    fixed(row) {
        this.run(row.test ? row.yes : row.no);
    }
    loop(row) {
        for (;;) {
            if (this.steps++ > 1000) {
                throw new TooLong();
            }
            try {
                this.run(row.body);
            } catch (signal) {
                if (!(signal instanceof Left) || signal.mark !== row.mark) {
                    throw signal;
                }
                if (signal.kind === "break") {
                    return;
                }
            }
            this.run(row.step);
        }
    }
    // The result of a return stays in its slot while the finalizer runs.
    protect(row) {
        let waiting = null;
        const attempt = block => {
            try {
                this.run(block);
            } catch (signal) {
                if (signal instanceof TooLong) {
                    throw signal;
                }
                return signal;
            }
            return null;
        };
        waiting = attempt(row.body);
        if (waiting instanceof Failure && row.handler) {
            waiting = attempt(row.handler);
        }
        const taken = row.finalizer ? attempt(row.finalizer) : null,
            given = waiting?.slot ?? null;
        if (taken !== null && given !== null && !this.body.building) {
            this.release(this.take(given));
        }
        if (taken ?? waiting) {
            throw taken ?? waiting;
        }
    }
    break(row) {
        throw new Left("break", row.mark);
    }
    continue(row) {
        throw new Left("continue", row.mark);
    }
    return(row) {
        throw new Left("return", null, returned(this.body, row));
    }
    throw() {
        throw new Failure();
    }
}
// The same body as a function of a program. Its facts come from `verify`.
export class Tape {
    constructor(draws) {
        const program = (this.program = new Program()),
            { int32, uint32 } = program;
        this.items = program.array(int32, room);
        this.type = program.record("Tape", { count: uint32, items: this.items, next: int32, at: uint32 });
        this.numbers = program.array(int32, Math.max(1, draws.length));
        const drawn = [...draws.entries()]
            .filter(([, value]) => value !== 0)
            .map(([at, value]) => [at, program.number(value)]);
        this.draws = program.constant("draws", this.numbers, program.filled(this.numbers, Object.fromEntries(drawn)));
        // An object owns a value that has the loan. A body can put it into its result, where a loan alone would need a declared origin.
        this.holder = program.record("Holder", { tape: [this.type, "change"] });
        this.holding = this.hold();
        this.failure = program.failure();
        this.functions = new Map();
        this.types = [int32];
        types.forEach((_, type) => {
            if (type === failure) {
                this.types.push(this.failure);
            } else if (type !== 0) {
                this.declare(type);
            }
        });
        this.drawing = this.draw();
        this.makers = [this.drawing];
        types.forEach((_, type) => {
            if (type !== 0) {
                this.makers.push(type === failure ? this.failing() : this.maker(type));
            }
        });
    }
    part(place, at) {
        return [...place, field(at, [this.program.uint32, this.items, this.program.int32, this.program.uint32][at])];
    }
    lend(code, place) {
        return code.lend(code.temporary(this.type, "change"), place);
    }
    // Nothing here can fail, so no edge is added to the body.
    add(code, place, type) {
        const one = { constant: this.program.number(1, type) };
        code.write(place, code.compute(code.temporary(this.program[type]), "Add", place, one, { type }));
    }
    note(code, place, value) {
        const { int32, uint32 } = this.program,
            at = code.copy(code.temporary(uint32), this.part(place, 0)),
            item = [...this.part(place, 1), element(at, int32)];
        if (typeof value === "number") {
            code.writeConstant(item, this.program.number(value));
        } else {
            code.write(item, code.copy(code.temporary(int32), value));
        }
        this.add(code, this.part(place, 0), "uint32");
    }

    declare(type) {
        const { program } = this,
            { fields, duty } = types[type],
            content = Object.fromEntries(fields.map((inner, at) => ["f" + at, this.types[inner]]));
        const owner = program.record("Type" + type, { ...content, number: program.int32, tape: this.holder });
        this.types.push(owner);
        if (duty !== "release") {
            return;
        }
        const code = program.code(),
            it = code.input(owner, "change"),
            place = [it, target(owner)];
        this.note(
            code,
            [...place, field(fields.length + 1, this.holder), field(0, this.type), target(this.type)],
            [...place, field(fields.length, program.int32)],
        );
        program.cleanup(
            owner,
            [...fields.entries()]
                .filter(([, inner]) => owns(inner))
                .map(([at, inner]) => [at, this.types[inner]])
                .reverse(),
            code.done("close" + type),
        );
    }
    // The number and the tape of a new object.
    begin(code, object, type, place) {
        const { program } = this,
            { fields } = types[type],
            number = [object, field(fields.length, program.int32)],
            next = this.part(place, 2);
        code.begin(object);
        this.add(code, next, "int32");
        code.write(number, code.copy(code.temporary(program.int32), next));
        code.write(
            [object, field(fields.length + 1, this.holder)],
            code.call(this.holding, [this.lend(code, place)], code.temporary(this.holder)),
        );
        this.note(code, place, [code.compute(code.temporary(program.int32), "Add", number, slope, { type: "int32" })]);
    }
    hold() {
        const code = this.program.code(),
            list = code.input(this.type, "change"),
            out = code.output(this.holder),
            made = code.begin(code.temporary(this.holder));
        code.write([made, field(0, this.type)], this.lend(code, [list, target(this.type)]));
        code.complete(made);
        code.leave(out, made);
        return code.done("hold", out);
    }
    draw() {
        const { program } = this,
            code = program.code(),
            place = [code.input(this.type, "change"), target(this.type)],
            out = code.output(program.int32);
        const at = code.copy(code.temporary(program.uint32), this.part(place, 3));
        this.add(code, this.part(place, 3), "uint32");
        code.leave(
            out,
            code.copy(
                code.temporary(program.int32),
                code.constantPlace(this.draws, this.numbers, element(at, program.int32)),
            ),
        );
        return code.done("draw", out);
    }
    failing() {
        const { program } = this,
            code = program.code(),
            out = code.output(this.failure);
        code.input(this.type, "change");
        code.leave(
            out,
            code.builtIn("error", this.failure, [{ constant: program.textValue("x") }], code.temporary(this.failure)),
        );
        return code.done("make" + failure, out);
    }
    maker(type) {
        const { program } = this,
            code = program.code(),
            place = [code.input(this.type, "change"), target(this.type)],
            out = code.output(this.types[type]);
        const it = code.temporary(this.types[type]);
        this.begin(code, it, type, place);
        types[type].fields.forEach((inner, at) => {
            const value = code.call(this.makers[inner], [this.lend(code, place)], code.temporary(this.types[inner]));
            code.write([it, field(at, this.types[inner])], value);
        });
        code.complete(it);
        code.leave(out, it);
        return code.done("make" + type, out);
    }
    // The function that a row calls.
    callee(row, body) {
        const inputs = (row.inputs ?? []).map(slot => body.slots[slot].type),
            result = (row.to ?? null) === null ? null : body.slots[row.to].type;
        const key = [row.instance, result, ...inputs].join(" ");
        if (!this.functions.has(key)) {
            this.functions.set(key, this.function(row.instance === 1, inputs, result));
        }
        return this.functions.get(key);
    }
    function(fails, inputs, result) {
        const { program } = this,
            code = program.code(),
            place = [code.input(this.type, "change"), target(this.type)];
        for (const type of inputs) {
            code.input(this.types[type]);
        }
        if (fails) {
            const drawn = code.call(this.drawing, [this.lend(code, place)], code.temporary(program.int32));
            code.choose([code.compare(code.temporary(program.truth), "equal", [drawn], 0)], () => this.fail(code));
        }
        if (result === null) {
            return code.done("function");
        }
        const out = code.output(this.types[result]);
        code.leave(out, code.call(this.makers[result], [this.lend(code, place)], code.temporary(this.types[result])));
        return code.done("function", out);
    }
    fail(code) {
        code.raise(
            code.builtIn(
                "error",
                this.failure,
                [{ constant: this.program.textValue("x") }],
                code.temporary(this.failure),
            ),
        );
    }

    // The body, and a function that calls it as the reference does.
    body(body) {
        const writer = new Writer(this, body),
            written = writer.function(),
            { program } = this;
        const code = program.code(),
            place = [code.input(this.type, "change"), target(this.type)];
        const inputs = body.slots
            .filter(({ kind }) => kind === "input")
            .map(({ type }) =>
                code.call(this.makers[type], [this.lend(code, place)], code.temporary(this.types[type])),
            );
        const result = body.slots.find(({ kind }) => kind === "result");
        code.call(
            written,
            [...inputs, this.lend(code, place)],
            result === undefined ? -1 : code.temporary(this.types[result.type]),
        );
        return code.done("run");
    }
    // Runs each body from its own position in the draws, and gives the events of all.
    events(runs) {
        const { program } = this,
            code = program.code(),
            out = code.output(this.type),
            made = code.begin(code.temporary(this.type));
        for (const [at, type] of [
            [0, "uint32"],
            [2, "int32"],
            [3, "uint32"],
        ]) {
            code.writeConstant([made, field(at, program[type])], program.number(0, type));
        }
        code.write([made, field(1, this.items)], code.fill(code.temporary(this.items)));
        code.complete(made);
        const tape = code.local(this.type);
        code.write([tape], made);
        for (const [run, start] of runs) {
            code.writeConstant([tape, field(3, program.uint32)], program.number(start, "uint32"));
            code.protect(
                () => code.call(run, [this.lend(code, [tape])]),
                () => this.note(code, [tape], -1),
            );
        }
        const end = code.leave(out, code.move(code.temporary(this.type), [tape]));
        code.facts({});
        const value = program.value(code.done("start", out));
        if (!Array.isArray(value)) {
            throw new Error("The outcome is " + value);
        }
        return Array.from({ length: value[0] }, (_, at) => value[1].filled[at] ?? 0);
    }
}

class Writer {
    constructor(tape, body) {
        Object.assign(this, {
            tape,
            body,
            program: tape.program,
            code: tape.program.code(),
            slots: [],
            loops: new Map(),
        });
    }
    function() {
        const { body, code, tape } = this;
        // The tape is the last input. It is a loan, so it owes nothing.
        this.open(0);
        this.place = [code.input(tape.type, "change"), target(tape.type)];
        const result = body.slots.findIndex(({ kind }) => kind === "result");
        // Without a result `done` writes the return at the end.
        this.block(result < 0 ? body.operations.slice(0, -1) : body.operations);
        return code.done("body", result < 0 ? -1 : this.slots[result]);
    }
    // The slots of a scope, in the order of the body.
    open(mark) {
        this.body.slots.forEach(({ kind, type = 0, scope = 0 }, slot) => {
            if (scope !== mark) {
                return;
            }
            const made = {
                input: "input",
                result: "output",
                local: "local",
                temporary: "temporary",
                loan: "temporary",
                error: "error",
                pending: "error",
            }[kind];
            if (made === "error") {
                this.slots[slot] = this.code.error(this.tape.types[type]);
                return;
            }
            this.slots[slot] = this.code[made](this.tape.types[type], kind === "loan" ? "read" : "value");
        });
    }
    at(place) {
        const [slot, ...fields] = list(place),
            steps = [this.slots[slot]];
        let { type } = this.body.slots[slot];
        for (const at of fields) {
            steps.push(field(at, this.tape.types[(type = types[type].fields[at])]));
        }
        return steps;
    }
    block(rows) {
        for (const row of rows) {
            this[row.kind](row);
        }
    }

    copy(row) {
        this.code.copy(this.slots[row.to], this.at(row.from));
    }
    move(row) {
        this.code.move(this.slots[row.to], this.at(row.from));
    }
    lend(row) {
        this.code.lend(this.slots[row.to], this.at(row.from), "read");
    }
    write(row) {
        this.code.write(this.at(row.to), this.slots[row.value]);
    }
    set(row) {
        this.code.writeConstant(this.at(row.to), this.program.number(constantOf(row)));
    }
    begin(row) {
        this.tape.begin(this.code, this.slots[row.to], this.body.slots[row.to].type, this.place);
    }
    complete(row) {
        this.code.complete(this.slots[row.to]);
    }
    arithmetic(row) {
        this.code.compute(
            this.slots[row.to],
            row.divide ? "Divide" : "Add",
            [this.slots[row.left]],
            [this.slots[row.right]],
            // Match the reference's signed 32-bit addition even for an INT_MAX draw.
            { wrapping: !row.divide },
        );
    }
    call(row) {
        const { code, tape } = this,
            loan = tape.lend(code, this.place);
        code.call(
            tape.callee(row, this.body),
            [loan, ...(row.inputs ?? []).map(slot => this.slots[slot])],
            (row.to ?? null) === null ? -1 : this.slots[row.to],
        );
    }
    scope(row) {
        this.code.scope(() => {
            this.open(row.mark);
            this.block(row.body);
        });
    }
    choose(row) {
        const { code } = this;
        code.choose(
            [code.compare(code.temporary(this.program.truth), "equal", [this.slots[row.test]], 0)],
            () => this.block(row.yes),
            () => this.block(row.no),
        );
    }
    fixed(row) {
        this.code.choose(
            { constant: this.program.truthValue(row.test) },
            () => this.block(row.yes),
            () => this.block(row.no),
        );
    }
    loop(row) {
        this.code.loop(
            mark => {
                this.loops.set(row.mark, mark);
                this.block(row.body);
            },
            () => this.block(row.step),
        );
    }
    protect(row) {
        this.code.guard({
            body: () => this.block(row.body),
            handler:
                row.handler &&
                (() => {
                    this.block(row.handler);
                    return this.slots[row.error];
                }),
            finalizer: row.finalizer && (() => this.block(row.finalizer)),
            pending: this.slots[row.pending],
        });
    }
    return(row) {
        const slot = returned(this.body, row);
        this.code.end(slot === null ? undefined : this.slots[slot]);
    }
    break(row) {
        this.code.break(this.loops.get(row.mark));
    }
    continue(row) {
        this.code.continue(this.loops.get(row.mark));
    }
    throw(row) {
        if (this.body.slots[row.error].type === failure) {
            this.code.raise(this.slots[row.error]);
        } else {
            this.tape.fail(this.code);
        }
    }
}
