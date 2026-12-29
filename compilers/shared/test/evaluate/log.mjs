import { element, field, target } from "./build.mjs";

// A program with a list of events that every function can write to, and a class whose hook writes to it.
export class Log {
    constructor(program, length = 64, first = () => {}) {
        this.program = program;
        this.items = program.array(program.int32, length);
        this.type = program.record("Log", { count: program.uint32, items: this.items });
        this.owner = program.record("Owner", { number: program.int32, log: [this.type, "change"] });
        // A function that is written before the hook.
        this.first = first(this);
        this.hook = this.closes(this.owner);
        program.cleanup(this.owner, [], this.hook);
    }
    // A hook that writes the number of the object, and then a function of the test.
    closes(owner, then = () => {}) {
        const { program } = this,
            code = program.code(),
            it = code.input(owner, "change");
        this.note(
            code,
            [it, target(owner), field(1, this.type), target(this.type)],
            [it, target(owner), field(0, program.int32)],
        );
        then(code, it);
        return code.done("close");
    }
    // Adds an event. The value is a number or a place.
    note(code, log, value) {
        const { int32, uint32 } = this.program,
            at = code.temporary(uint32),
            one = { constant: this.program.number(1, "uint32") };
        code.copy(at, [...log, field(0, uint32)]);
        const place = [...log, field(1, this.items), element(at, int32)];
        if (typeof value === "number") {
            code.writeConstant(place, this.program.number(value));
        } else {
            code.write(place, code.copy(code.temporary(int32), value));
        }
        code.write(
            [...log, field(0, uint32)],
            code.compute(code.temporary(uint32), "Add", [at], one, { type: "uint32" }),
        );
    }
    // An empty list in a local variable.
    begin(code) {
        const log = code.local(this.type),
            made = code.begin(code.temporary(this.type));
        code.writeConstant([made, field(0, this.program.uint32)], this.program.number(0, "uint32"));
        code.write([made, field(1, this.items)], code.fill(code.temporary(this.items)));
        code.complete(made);
        code.write([log], made);
        return log;
    }
    // A new owner in a temporary. `log` is a place.
    make(code, log, number, owner = this.owner) {
        const made = code.begin(code.temporary(owner));
        code.writeConstant([made, field(0, this.program.int32)], this.program.number(number));
        code.write([made, field(1, this.type)], code.lend(code.temporary(this.type, "change"), log));
        code.complete(made);
        return made;
    }
    // An owner in a new local variable.
    own(code, log, number, owner = this.owner) {
        const it = code.local(owner);
        code.write([it], this.make(code, log, number, owner));
        return it;
    }
    // Evaluates a function that writes to the list, and gives the events. An outcome that is not a value comes first.
    events(write, limits) {
        const { program } = this,
            code = program.code(),
            out = code.output(this.type),
            log = this.begin(code);
        write(code, [log]);
        code.leave(out, code.move(code.temporary(this.type), [log]));
        const value = program.value(code.done("events", out), limits);
        if (!Array.isArray(value)) {
            return value;
        }
        const [count, items] = value,
            list = items.filled ? Array.from({ length: count }, (_, at) => items.filled[at] ?? 0) : items;
        return list.slice(0, count);
    }
}
