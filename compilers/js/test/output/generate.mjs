// Random output trees as plain objects. A seed always gives the same tree.
export const { random } = await import(
    new URL("../test/cases/generated/random.mjs", import.meta.resolve("@tsonic/host/build"))
);

export const binary = [
    "+",
    "-",
    "*",
    "/",
    "%",
    "**",
    "&",
    "|",
    "^",
    "<<",
    ">>",
    ">>>",
    "===",
    "!==",
    "<",
    "<=",
    ">",
    ">=",
    "&&",
    "||",
    "??",
];
const unary = ["-", "!", "~", "typeof"];
const wanted = [
    "a",
    "a",
    "b",
    "value",
    "a_1",
    "a_2",
    "value_1",
    "$1",
    "$2",
    "$l0",
    null,
    null,
    "await",
    "eval",
    "let",
    "yield",
    "arguments",
    "Math",
    "Array",
    "Error",
    "1x",
    "",
    "a-b",
    "λ",
    "𝒳",
    "x\u200d",
    "ʼn",
    "__proto__",
    "of",
    "undefined",
];
const names = [
    "x",
    "y",
    "length",
    "class",
    "a b",
    "1",
    "",
    "λ",
    "__proto__",
    "constructor",
    '"',
    "\n",
    "\u2028",
    "𝒳",
    "prototype",
];
const texts = [
    "",
    "plain",
    "\"quoted\" 'text' `${x}`",
    "\\ \n \r \t \b \f \v \0",
    "\u2028\u2029\u007f\u0001\u001f",
    "𝒳 λ é",
    "</script>",
    "\x001",
];

function declare(state) {
    return { wanted: state.r.pick(wanted) };
}

function expression(state, scope, depth) {
    state.budget -= 1;
    const leaf = depth > 9 || state.budget < 0 || state.r.chance(25);
    const sub = () => expression(state, scope, depth + 1);
    const list = most => Array.from({ length: state.r.below(most + 1) }, sub);
    if (leaf) {
        switch (state.r.below(10)) {
            case 0:
                return { kind: "imul" };
            case 1:
                return { kind: "nothing", empty: state.r.chance(50) };
            case 2:
                return { kind: "text", value: state.r.pick(texts) };
            case 3:
                return { kind: "truth", value: state.r.chance(50) };
            case 4:
                return {
                    kind: "integer",
                    negative: state.r.chance(40),
                    magnitude: state.r.pick([0, 1, 7, state.r.next()]),
                };
            case 5:
                return {
                    kind: "wide",
                    high: state.r.pick([0, state.r.next()]),
                    low: state.r.next(),
                    signed: state.r.chance(50),
                };
            case 6:
                return {
                    kind: "float",
                    high: state.r.pick([0, 0x7ff00000, 0xfff00000, 0x7ff80000, 0x3ff80000, 0x80000000, state.r.next()]),
                    low: state.r.pick([0, state.r.next()]),
                    single: state.r.chance(20),
                };
            case 7:
                return { kind: "this" };
            default:
                return scope.names.length
                    ? { kind: "reference", binding: state.r.pick(scope.names) }
                    : { kind: "nothing", empty: false };
        }
    }
    switch (state.r.below(scope.star ? 16 : 15)) {
        case 0:
            return { kind: "member", object: sub(), name: state.r.pick(names) };
        case 1:
            return { kind: "element", object: sub(), index: sub() };
        case 2:
            return { kind: "invoke", callee: sub(), inputs: list(3) };
        case 3:
            return {
                kind: "create",
                binding: scope.names.length && state.r.chance(50) ? state.r.pick(scope.names) : null,
                inputs: list(3),
            };
        case 4:
        case 5:
            return { kind: "unary", operator: state.r.pick(unary), operand: sub() };
        case 6:
        case 7:
        case 8:
            return { kind: "binary", operator: state.r.pick(binary), left: sub(), right: sub() };
        case 9:
            return { kind: "choice", test: sub(), yes: sub(), no: sub() };
        case 10:
            return { kind: "assign", target: place(state, scope, depth + 1), value: sub() };
        case 11:
            return { kind: "sequence", items: [sub(), ...list(2), sub()] };
        case 12:
            return { kind: "array", items: list(3) };
        case 13:
            return {
                kind: "object",
                fields: [...new Set(Array.from({ length: state.r.below(4) }, () => state.r.pick(names)))].map(name => ({
                    name,
                    value: sub(),
                })),
            };
        case 14:
            return routine(state, state.r.chance(60) ? "arrow" : "anonymous", scope, depth + 1);
        default:
            return { kind: "yield", value: sub() };
    }
}

function place(state, scope, depth) {
    const object = () => expression(state, scope, depth);
    if (scope.names.length && state.r.chance(50)) {
        return { kind: "reference", binding: state.r.pick(scope.names) };
    }
    return state.r.chance(50)
        ? { kind: "member", object: object(), name: state.r.pick(names) }
        : { kind: "element", object: object(), index: object() };
}

function routine(state, kind, scope, depth) {
    const star = kind !== "arrow" && state.r.chance(40);
    const parameters = Array.from({ length: state.r.below(4) }, () => declare(state));
    const inside = { names: [...scope.names, ...parameters], star, loops: [], blocks: [], loop: false };
    return { kind, star, parameters, body: block(state, inside, depth) };
}

function block(state, outer, depth) {
    const count = depth > 9 || state.budget < 0 ? state.r.below(2) : state.r.below(5);
    const declared = Array.from({ length: count }, () => (state.r.chance(35) ? declare(state) : null));
    const scope = { ...outer, names: [...outer.names, ...declared.filter(Boolean)] };
    return declared.map(binding => statement(state, scope, depth, binding));
}

function statement(state, scope, depth, binding) {
    state.budget -= 1;
    const value = () => expression(state, scope, depth + 1);
    const inner = (change = {}) => block(state, { ...scope, ...change }, depth + 1);
    if (binding) {
        return state.r.chance(60)
            ? { kind: "constant", binding, value: value() }
            : { kind: "variable", binding, value: state.r.chance(70) ? value() : null };
    }
    switch (state.r.below(9)) {
        case 0:
            return { kind: "return", value: state.r.chance(70) ? value() : null };
        case 1:
            return { kind: "raise", value: value() };
        case 2:
        case 3:
            return { kind: "if", test: value(), yes: inner(), no: state.r.chance(50) ? inner() : null };
        case 4: {
            const own = state.r.chance(50) ? { label: state.label++ } : null;
            const body = inner({
                loop: true,
                loops: own ? [...scope.loops, own] : scope.loops,
                blocks: own ? [...scope.blocks, own] : scope.blocks,
            });
            if (state.r.chance(30)) {
                return { kind: "do", label: own, body, test: value() };
            }
            return {
                kind: "repeat",
                label: own,
                test: state.r.chance(70) ? value() : null,
                step: state.r.chance(50) ? value() : null,
                body,
            };
        }
        case 5: {
            if (scope.blocks.length && state.r.chance(50)) {
                return { kind: "break", label: state.r.pick(scope.blocks) };
            }
            if (scope.loops.length && state.r.chance(50)) {
                return { kind: "continue", label: state.r.pick(scope.loops) };
            }
            if (scope.loop) {
                return { kind: state.r.chance(50) ? "break" : "continue", label: null };
            }
            return { kind: "evaluate", value: value() };
        }
        case 6: {
            const body = inner();
            if (state.r.chance(30)) {
                return { kind: "protect", body, handler: null, finalizer: inner() };
            }
            const caught = state.r.chance(70) ? declare(state) : null;
            const handler = inner(caught ? { names: [...scope.names, caught] } : {});
            return { kind: "protect", body, binding: caught, handler, finalizer: state.r.chance(40) ? inner() : null };
        }
        case 7: {
            const own = state.r.chance(60) ? { label: state.label++ } : null;
            return { kind: "group", label: own, body: inner({ blocks: own ? [...scope.blocks, own] : scope.blocks }) };
        }
        default:
            return { kind: "evaluate", value: value() };
    }
}

export function generate(seed) {
    const r = random(seed);
    const state = { r, budget: 20 + r.below(150), label: 0 };
    const items = [];
    const top = { names: [], star: false, loops: [], blocks: [], loop: false };
    const kinds = Array.from({ length: 1 + r.below(6) }, () =>
        r.pick(["function", "function", "constant", "import", "expression", "export", "reexport"]),
    );
    const bindings = kinds.map(kind => (["function", "constant", "import"].includes(kind) ? declare(state) : null));
    top.names = bindings.filter(Boolean);
    kinds.forEach((kind, index) => {
        const binding = bindings[index];
        const exported = "out" + index + r.pick(["", " spaced", "λ"]);
        if (kind === "function") {
            items.push({ ...routine(state, "function", top, 1), binding });
        } else if (kind === "constant") {
            items.push({ kind: "constant", binding, value: expression(state, top, 1) });
        } else if (kind === "import") {
            items.push({
                kind: "import",
                specifier: "./m" + index + ".mjs",
                name: r.pick(["x", "default", "two words"]),
                binding,
            });
        } else if (kind === "reexport") {
            items.push({ kind: "reexport", specifier: "node:fs", name: r.pick(["x", "default"]), exported });
        } else if (kind === "export" && top.names.length) {
            items.push({ kind: "export", binding: r.pick(top.names), name: exported });
        } else {
            items.push({
                kind: "function",
                binding: declare(state),
                parameters: [],
                star: false,
                body: [{ kind: "evaluate", value: expression(state, top, 1) }],
            });
        }
    });
    return items;
}
