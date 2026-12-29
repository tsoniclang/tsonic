import assert from "node:assert/strict";
import { before, test } from "node:test";
import { field, load, Program, target } from "./build.mjs";
import { Log } from "./log.mjs";

before(load);

class Failure extends Error {}
class Left extends Error {
    constructor(kind, loop) {
        super(kind);
        this.kind = kind;
        this.loop = loop;
    }
}

// Writes a body and what it has to do at the same time. A step of the model writes its events to a list.
class Pair {
    constructor(program, log, broken) {
        Object.assign(this, { program, log, broken, code: program.code(), scopes: [], loops: [], numbers: 0 });
        this.list = this.code.input(log.type, "change");
        this.place = [this.list, target(log.type)];
        this.exits = [];
        this.previous = new Map();
        this.failure = program.failure();
    }
    // Another number for each event. Hooks fail for the numbers from 5000.
    next() {
        return (this.numbers += 1);
    }
    note() {
        const value = this.next();
        this.log.note(this.code, this.place, value);
        return events => {
            events.push(value);
        };
    }
    own(slots, fails = false) {
        const number = this.next() + (fails ? 5000 : 0),
            it = this.log.own(this.code, this.place, number, this.broken);
        slots.push({ slot: it, number });
        return it;
    }
    // Every way out of the scope releases all owners.
    scope(write, fails = []) {
        const owners = [];
        let inside, first;
        const mark = this.code.scope(() => {
            for (const failing of fails) {
                this.own(owners, failing);
            }
            first = this.code.count();
            inside = write(owners);
        });
        const steps = [...owners].reverse().map(({ slot }) => ({ place: [slot], type: this.broken })),
            rows = [];
        for (let operation = first; operation < this.code.last(); operation += 1) {
            for (const way of ["completed", "failed", "left", "released"]) {
                rows.push([operation, way, steps]);
            }
        }
        this.exits[mark] = rows;
        return events => {
            const close = position => {
                if (position < 0) {
                    return;
                }
                try {
                    events.push(owners[position].number);
                    if (owners[position].number >= 5000) {
                        throw new Failure("ZeroDivisor");
                    }
                } finally {
                    close(position - 1);
                }
            };
            try {
                inside(events);
            } finally {
                close(owners.length - 1);
            }
        };
    }
    protect(body, handler, finalizer) {
        const run = {};
        this.code.protect(
            () => {
                run.body = body();
            },
            handler &&
                (() => {
                    run.handler = handler();
                }),
            finalizer &&
                (() => {
                    run.finalizer = finalizer();
                }),
        );
        return events => {
            try {
                try {
                    run.body(events);
                } catch (error) {
                    if (!run.handler || !(error instanceof Failure)) {
                        throw error;
                    }
                    run.handler(events);
                }
            } finally {
                if (run.finalizer) {
                    run.finalizer(events);
                }
            }
        };
    }
    // Two rounds.
    loop(body, step) {
        const {
                code,
                program: { int32, truth },
            } = this,
            rounds = code.local(int32),
            owner = {},
            run = {};
        code.writeConstant([rounds], this.program.number(0));
        code.loop(
            mark => {
                code.choose([code.compare(code.temporary(truth), "equal", [rounds], 2)], () => code.break(mark));
                code.write([rounds], code.compute(code.temporary(int32), "Add", [rounds], 1));
                this.loops.push({ mark, owner });
                run.body = body();
            },
            () => {
                run.step = step();
                this.loops.pop();
            },
        );
        // False after a break.
        const part = (write, events) => {
            try {
                write(events);
            } catch (left) {
                if (!(left instanceof Left) || left.loop !== owner) {
                    throw left;
                }
                return left.kind === "continue";
            }
            return true;
        };
        return events => {
            for (let round = 0; round < 2; round += 1) {
                if (part(run.body, events) === false || part(run.step, events) === false) {
                    return;
                }
            }
        };
    }
    raise() {
        const { code } = this;
        code.raise(
            code.builtIn(
                "error",
                this.failure,
                [{ constant: this.program.textValue("x") }],
                code.temporary(this.failure),
            ),
        );
        return () => {
            throw new Failure("Throw");
        };
    }
}

// What can be around a departure. `inside` writes it.
const around = {
    scope: (pair, inside) => pair.scope(() => inside(), [false, false]),
    "failing release": (pair, inside) => pair.scope(() => inside(), [false, true, true, false]),
    choice: (pair, inside) => {
        let run;
        pair.code.choose([pair.code.compare(pair.code.temporary(pair.program.truth), "equal", 1, 1)], () => {
            run = inside();
        });
        return run;
    },
    loop: (pair, inside) => pair.loop(inside, () => pair.note()),
    step: (pair, inside) => pair.loop(() => pair.note(), inside),
    protected: (pair, inside) => pair.protect(inside, () => pair.note()),
    handler: (pair, inside) => pair.protect(() => pair.raise(), inside),
    "with finalizer": (pair, inside) => pair.protect(inside, undefined, () => pair.note()),
    "with both": (pair, inside) =>
        pair.protect(
            inside,
            () => pair.note(),
            () => pair.note(),
        ),
    finalizer: (pair, inside) => pair.protect(() => pair.note(), undefined, inside),
    "finalizer after an error": (pair, inside) => pair.protect(() => pair.raise(), undefined, inside),
    "finalizer after a return": (pair, inside) => pair.protect(() => departures.return(pair), undefined, inside),
    "finalizer of a handler that fails": (pair, inside) =>
        pair.protect(
            () => pair.raise(),
            () => pair.raise(),
            inside,
        ),
};

// Null, and no body, if there is no such loop.
const jump = (pair, kind, loop) => {
    if (loop === undefined) {
        pair.missing = true;
        return null;
    }
    pair.code[kind](loop.mark);
    return () => {
        throw new Left(kind, loop.owner);
    };
};
const departures = {
    end: pair => pair.note(),
    return: pair => {
        pair.code.end();
        return () => {
            throw new Left("return");
        };
    },
    break: pair => jump(pair, "break", pair.loops.at(-1)),
    continue: pair => jump(pair, "continue", pair.loops.at(-1)),
    "break of the outer loop": pair => jump(pair, "break", pair.loops.at(-2)),
    "continue of the outer loop": pair => jump(pair, "continue", pair.loops.at(-2)),
    throw: pair => pair.raise(),
    fault: pair => {
        pair.code.compute(pair.code.temporary(pair.program.int32), "Divide", 1, 0);
        return () => {
            throw new Failure("ZeroDivisor");
        };
    },
    "failed call": pair => {
        pair.code.call(pair.failing, []);
        return () => {
            throw new Failure("ShiftRange");
        };
    },
    // The new value is there although the release of the old one fails.
    replacement: pair =>
        pair.scope(owners => {
            const slot = pair.own(owners, true),
                old = owners[0].number,
                number = pair.next();
            pair.code.write([slot], pair.log.make(pair.code, pair.place, number, pair.broken));
            pair.previous.set(pair.code.last(), [{ place: [slot], type: pair.broken }]);
            owners[0].number = number;
            return events => {
                events.push(old);
                throw new Failure("ZeroDivisor");
            };
        }),
};

function make(frames, departure) {
    const program = new Program(),
        log = new Log(program),
        broken = program.record("Broken", { number: program.int32, log: [log.type, "change"] });
    program.cleanup(
        broken,
        [],
        log.closes(broken, (code, it) => {
            const { int32, truth } = program;
            code.choose(
                [code.compare(code.temporary(truth), "greater or equal", [it, target(broken), field(0, int32)], 5000)],
                () => code.compute(code.temporary(int32), "Divide", 1, 0),
            );
        }),
    );
    const failing = program.code();
    failing.compute(failing.temporary(program.int32), "ShiftLeft", 1, { constant: program.number(32, "uint32") });
    const pair = new Pair(program, log, broken);
    pair.failing = failing.done("failing");
    const write = depth => {
        if (depth === frames.length) {
            return departures[departure](pair);
        }
        const run = around[frames[depth]](pair, () => write(depth + 1));
        const after = pair.note();
        return events => {
            run(events);
            after(events);
        };
    };
    const run = write(0);
    if (pair.missing) {
        return null;
    }
    pair.code.facts({
        exits: Array.from({ length: Math.max(pair.exits.length, 1) }, (_, mark) => pair.exits[mark] ?? []),
        previous: pair.previous,
    });
    const inner = pair.code.done("inner"),
        events = [];
    let ending = "end";
    try {
        run(events);
    } catch (error) {
        if (error instanceof Failure) {
            ending = error.message;
        } else if (!(error instanceof Left) || error.kind !== "return") {
            throw error;
        }
    }
    return { program, log, inner, events, ending };
}

// Every departure through every region, every pair of regions and every three of them.
test("a departure runs the releases, handlers and finalizers around it", () => {
    let count = 0;
    const names = Object.keys(around);
    const paths = [
        [],
        ...names.map(name => [name]),
        ...names.flatMap(first => names.map(second => [first, second])),
        ...names.flatMap(first => names.flatMap(second => names.map(third => [first, second, third]))),
    ];
    for (const frames of paths) {
        for (const departure of Object.keys(departures)) {
            const made = make(frames, departure);
            if (made === null) {
                continue;
            }
            count += 1;
            const { program, log, inner, events, ending } = made,
                title = [...frames, departure].join(" > ");
            assert.deepEqual(
                log.events((code, place) => {
                    code.protect(
                        () => code.call(inner, [code.loan(place, log.type)]),
                        () => log.note(code, place, -1),
                    );
                }),
                ending === "end" ? events : [...events, -1],
                title,
            );
            // Without a handler the request ends with the last error.
            const again = make(frames, departure),
                code = again.program.code(),
                own = again.log.begin(code);
            code.call(again.inner, [code.loan([own], again.log.type)]);
            assert.equal(
                again.program.evaluate(code.done("start")).run(),
                ending === "end" ? "produced" : "escaped: " + ending,
                title,
            );
        }
    }
    assert.ok(count > 15_000, String(count));
});

// The evaluator can receive a body with a failing hook even though the language would refuse the hook.
function withFailure() {
    const program = new Program(),
        log = new Log(program),
        broken = program.record("Broken", { number: program.int32, log: [log.type, "change"] });
    program.cleanup(
        broken,
        [],
        log.closes(broken, code => {
            code.compute(code.temporary(program.int32), "Divide", 1, 0);
        }),
    );
    return { program, log, broken };
}

test("a result that was stored is released if a release fails after the return", () => {
    for (const region of ["root", "scope", "protected"]) {
        const { program, log, broken } = withFailure();
        const code = program.code(),
            list = code.input(log.type, "change"),
            place = [list, target(log.type)],
            out = code.output(log.owner);
        let end = 0,
            slot = 0;
        const inside = () => {
            slot = log.own(code, place, 1, broken);
            end = code.leave(out, log.make(code, place, 2));
        };
        let mark = 0;
        if (region === "protected") {
            code.protect(
                scope => {
                    mark = scope;
                    inside();
                },
                null,
                () => log.note(code, place, 3),
            );
        } else if (region === "scope") {
            mark = code.scope(inside);
        } else {
            inside();
        }
        const exits = Array.from({ length: mark + 1 }, () => []);
        exits[mark].push([end, "left", [{ place: [slot], type: broken }]]);
        if (mark !== 0) {
            exits[0].push([end, "left", []]);
        }
        exits[mark].push([end, "lost", [{ place: [out], type: log.owner }]]);
        code.facts({ exits });
        const inner = code.done("inner", out, log.owner);
        assert.deepEqual(
            log.events((outer, at) => {
                outer.protect(
                    () => outer.call(inner, [outer.loan(at, log.type)], outer.temporary(log.owner)),
                    () => log.note(outer, at, -1),
                );
            }),
            region === "protected" ? [1, 2, 3, -1] : [1, 2, -1],
            region,
        );
    }
});
