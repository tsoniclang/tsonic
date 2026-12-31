// Random output trees as plain objects. A seed always gives the same tree.
export function random(seed) {
    let state = seed >>> 0;
    const next = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (t ^ (t >>> 14)) >>> 0;
    };
    const below = count => next() % count;
    return { next, below, pick: list => list[below(list.length)], chance: percent => below(100) < percent };
}

export const binary = [
    "+",
    "-",
    "*",
    "/",
    "//",
    "%",
    "&",
    "|",
    "^",
    "<<",
    ">>",
    "==",
    "!=",
    "<",
    "<=",
    ">",
    ">=",
    "and",
    "or",
];
const unary = ["-", "not", "~"];
export const types = ["Int32", "Int64", "UInt32", "Float64", "Bool", "String"];
const wanted = [
    "a",
    "a",
    "b",
    "value",
    "a_1",
    "a_2",
    "value_1",
    "t_1",
    null,
    null,
    "Int32",
    "String",
    "Bool",
    "in",
    "ref",
    "self",
    "print",
    "$x",
    "λ",
    "𝒳",
    "ʼn",
    "__init__",
    "pass",
    "Int32_1",
];
const texts = [
    "",
    "plain",
    "\"quoted\" 'text' {x}",
    "\\ \n \r \t \b \f \v \0",
    "\u2028\u007f\u0001\u001f",
    "𝒳 λ é",
    "`tick`",
    "\x001",
];

function generator(r) {
    let budget = 20 + r.below(150);
    const declare = () => ({ wanted: r.pick(wanted) });
    const type = () => r.pick(types);

    function expression(names, depth) {
        budget -= 1;
        const sub = () => expression(names, depth + 1);
        if (depth > 9 || budget < 0 || r.chance(25)) {
            switch (r.below(8)) {
                case 0:
                    return { kind: "intrinsic", name: type() };
                case 1:
                    return { kind: "text", value: r.pick(texts) };
                case 2:
                    return { kind: "truth", value: r.chance(50) };
                case 3:
                case 4:
                    return {
                        kind: "integer",
                        high: r.pick([0, 0xffffffff, r.next()]),
                        low: r.pick([0, 1, r.next()]),
                        signed: r.chance(50),
                    };
                case 5:
                    return {
                        kind: "float",
                        high: r.pick([0, 0x80000000, 0x3ff80000, (r.next() & 0xbfffffff) >>> 0]),
                        low: r.pick([0, 0x3f800000, (r.next() & 0xbfffffff) >>> 0]),
                        single: r.chance(30),
                    };
                default:
                    return names.length
                        ? { kind: "reference", binding: r.pick(names) }
                        : { kind: "truth", value: true };
            }
        }
        switch (r.below(8)) {
            case 0:
                return { kind: "invoke", callee: sub(), inputs: Array.from({ length: r.below(4) }, sub) };
            case 1:
            case 2:
                return { kind: "unary", operator: r.pick(unary), operand: sub() };
            case 3:
                return { kind: "choice", test: sub(), yes: sub(), no: sub() };
            default:
                return { kind: "binary", operator: r.pick(binary), left: sub(), right: sub() };
        }
    }

    // `names` are the bindings that a statement can see: those of the outer blocks and the earlier ones of its own.
    function block(outer, depth) {
        const names = [...outer],
            rows = [];
        for (let count = depth > 6 || budget < 0 ? r.below(2) : r.below(5); count > 0; count -= 1) {
            const row = statement(names, depth);
            rows.push(row);
            if (row.kind === "variable") {
                names.push(row.binding);
            }
        }
        return rows;
    }

    function statement(names, depth) {
        budget -= 1;
        const value = () => expression(names, depth + 1),
            inner = (more = []) => block([...names, ...more], depth + 1);
        switch (r.below(11)) {
            case 0:
            case 1:
            case 2:
                return { kind: "variable", type: type(), value: r.chance(70) ? value() : null, binding: declare() };
            case 3:
                return { kind: "return", value: r.chance(70) ? value() : null };
            case 4:
                return { kind: "raise", value: value() };
            case 5:
            case 6:
                return { kind: "if", test: value(), yes: inner(), no: r.chance(60) ? inner() : null };
            case 7:
                return {
                    kind: "while",
                    test: r.chance(70) ? value() : null,
                    body: [...inner(), { kind: "jump", out: r.chance(50) }],
                };
            case 8: {
                const error = declare();
                return { kind: "protect", body: inner(), error, handler: inner([error]) };
            }
            case 9:
                if (names.length > 0) {
                    const target = { kind: "reference", binding: r.pick(names) };
                    return {
                        kind: "assign",
                        target,
                        value: r.chance(50)
                            ? value()
                            : { kind: "binary", operator: r.pick(binary), left: target, right: value() },
                    };
                } // falls through
            default:
                return { kind: "evaluate", value: value(), used: r.chance(50) };
        }
    }

    return { declare, type, expression, block };
}

export function generate(seed) {
    const r = random(seed);
    const { declare, type, expression, block } = generator(r);
    const kinds = Array.from({ length: 1 + r.below(6) }, () => r.pick(["function", "function", "constant", "import"]));
    const bindings = kinds.map(declare);
    return kinds.map((kind, index) => {
        const binding = bindings[index];
        if (kind === "import") {
            return { kind, binding, module: "tsonic_program.m" + (index % 2), name: r.pick(["x", "in", "λ"]) };
        }
        if (kind === "constant") {
            return { kind, binding, type: type(), value: expression(bindings, 1) };
        }
        const parameters = Array.from({ length: r.below(4) }, () => ({
            convention: r.pick(["", "mut", "var"]),
            binding: declare(),
            type: type(),
        }));
        return {
            kind,
            binding,
            parameters,
            result: r.chance(60) ? type() : null,
            error: r.chance(40) ? r.pick(bindings) : null,
            body: block([...bindings, ...parameters.map(row => row.binding)], 1),
        };
    });
}
