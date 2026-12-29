// Unions whose members an AST has to put in order, written in several ways. The model below is the text of section 5 of the design of
// the AST in another form: it has its own types and knows nothing of the numbers that the compiler gives to them.
const head = `import { ast } from "lang:ast";
import { comptime } from "lang:comptime";
import { bfloat16 } from "lang:numbers";
import { Sequence, AsyncSequence } from "lang:sequences";
import { FunctionAst, TypeReference, TypeAst, UnionType, ListType } from "foreign";
class Table<K,V> { keys: K[]; values: V[]; constructor() { this.keys = []; this.values = []; } }
class Key<T> { n: int32; constructor() { this.n = 1; } }
class Pair<A, B> { n: int32; constructor() { this.n = 1; } }
class Vec<N extends comptime<int32>> { n: int32; constructor() { this.n = N; } }
class Item<T> { inside: T[]; constructor() { this.inside = []; } }
function at<T>(union: TypeAst, position: uint32): void {
    const list = ast<T[]>();
    if (!is<UnionType>(union) || !is<ListType>(list)) throw new Error("another kind");
    if (!union.members[position].same(list.element)) throw new Error("another order");
}
function whole(union: TypeAst, members: uint32, absent: boolean): void {
    if (!is<UnionType>(union) || union.members.len() !== members || union.absent !== absent) throw new Error("other members");
}
`;
const basics = [
    "boolean",
    "int8",
    "uint8",
    "int16",
    "uint16",
    "int32",
    "uint32",
    "int64",
    "uint64",
    "int128",
    "uint128",
    "float16",
    "bfloat16",
    "float32",
    "float64",
    "char",
    "string",
    "null",
];
// These have no place in the order. Two of them differ only in how they take their input.
const others = [
    "Task<int32>",
    "Task<string>",
    "Sequence<string>",
    "AsyncSequence<int32>",
    "() => int32",
    "(x: int32[]) => void",
    "(x: owned<int32[]>) => void",
];
const called = part => part.kind === null && part.name.startsWith("(");
const classes = ["Item", "Key", "Pair", "Table", "Vec"];

const basic = name => ({ kind: 0, name }),
    other = name => ({ kind: null, name });
const list = part => ({ kind: 2, parts: [part] }),
    array = (part, length) => ({ kind: 1, parts: [part], length });
const nominal = (name, parts, value = 0) => ({ kind: 5, name, parts, value });
const record = fields => ({ kind: 4, names: fields.map(row => row[0]), parts: fields.map(row => row[1]) });

// One text for each type, whatever the order in which it was written.
const key = type =>
    (type.key ??=
        type.kind === 6
            ? "|" + type.members.map(key).sort().join(" ") + "|"
            : JSON.stringify([type.kind, type.name, type.length, type.names, type.value, type.parts?.map(key)]));

// Members that are unions are taken apart, and equal ones are joined.
function union(types) {
    const members = new Map(types.flatMap(row => (row.kind === 6 ? row.members : [row])).map(row => [key(row), row]));
    return members.size === 1 ? [...members.values()][0] : { kind: 6, members: [...members.values()] };
}

const direction = (one, two) => (one < two ? -1 : one > two ? 1 : 0);
const absence = row => row.kind === 0 && row.name === "null";

// Null if the members have no order. Every pair decides, not only those that a sort would compare.
export function ordered(type) {
    const members = type.members.filter(row => !absence(row));
    if (members.some((one, i) => members.some((two, j) => i < j && compare(one, two) === null))) {
        return null;
    }
    return members.sort(compare);
}

function parts(one, two) {
    for (let i = 0; i < one.length && i < two.length; i += 1) {
        const order = compare(one[i], two[i]);
        if (order !== 0) {
            return order;
        }
    }
    return direction(one.length, two.length);
}

// Null if nothing decides.
function compare(one, two) {
    if (key(one) === key(two)) {
        return 0;
    }
    if (one.kind === null || two.kind === null) {
        return null;
    }
    if (one.kind !== two.kind) {
        return direction(one.kind, two.kind);
    }
    if (one.kind === 0) {
        return direction(basics.indexOf(one.name), basics.indexOf(two.name));
    }
    if (one.kind === 6) {
        const first = ordered(one),
            second = ordered(two);
        if (first === null || second === null) {
            return null;
        }
        const order = parts(first, second);
        return order === 0 ? direction(one.members.some(absence), two.members.some(absence)) : order;
    }
    if (one.kind === 4) {
        for (let i = 0; i < one.names.length && i < two.names.length; i += 1) {
            if (one.names[i] !== two.names[i]) {
                return direction(one.names[i], two.names[i]);
            }
        }
        if (one.names.length !== two.names.length) {
            return direction(one.names.length, two.names.length);
        }
    }
    if (one.kind === 5 && one.name !== two.name) {
        return direction(classes.indexOf(one.name), classes.indexOf(two.name));
    }
    if (one.kind === 5 && one.value !== two.value) {
        return direction(one.value, two.value);
    }
    const order = parts(one.parts, two.parts);
    return order === 0 && one.kind === 1 ? direction(one.length, two.length) : order;
}

// Whether every union that the AST shows has an order. The arguments of `Key` and `Pair` are nowhere in a public field.
function shown(type) {
    if (type.kind === 6) {
        return ordered(type) !== null && type.members.every(shown);
    }
    if (type.kind === 5) {
        return type.name === "Table" ? type.parts.every(shown) : type.name !== "Item" || shown(type.parts[0]);
    }
    return type.kind !== null && (type.parts ?? []).every(shown);
}

export class Draw {
    constructor(seed) {
        this.state = (seed * 2654435761 + 1) >>> 0;
    }
    below(count) {
        this.state ^= this.state << 13;
        this.state >>>= 0;
        this.state ^= this.state >>> 17;
        this.state ^= this.state << 5;
        this.state >>>= 0;
        return this.state % count;
    }
    of(rows) {
        return rows[this.below(rows.length)];
    }
    mixed(rows) {
        const left = [...rows],
            result = [];
        while (left.length > 0) {
            result.push(...left.splice(this.below(left.length), 1));
        }
        return result;
    }
}

// `hidden` is an argument that no public field has, where every type can stand.
function type(draw, depth, hidden) {
    const inner = () => type(draw, depth - 1, hidden),
        far = () => type(draw, depth - 1, true);
    const choice = depth === 0 ? draw.below(4) : draw.below(12);
    if (hidden && draw.below(5) === 0) {
        return other(draw.of(others));
    }
    if (choice < 3) {
        return basic(draw.of(draw.below(2) === 0 ? ["int32", "string"] : basics));
    }
    if (choice === 3) {
        return nominal("Vec", [], draw.below(7) - 3);
    }
    if (choice === 4) {
        return list(inner());
    }
    if (choice === 5) {
        return array(inner(), draw.below(3));
    }
    if (choice === 6) {
        return nominal("Table", [basic(draw.of(["string", "int32", "boolean"])), inner()]);
    }
    if (choice === 7) {
        return record(
            ["a", "ab", "b", "c"].filter((name, i) => i === 1 || draw.below(2) === 0).map(name => [name, inner()]),
        );
    }
    if (choice === 8) {
        return nominal("Item", [inner()]);
    }
    if (choice === 9) {
        return nominal("Key", [far()]);
    }
    if (choice === 10) {
        return nominal("Pair", [far(), far()]);
    }
    return union([inner(), inner(), ...(draw.below(3) === 0 ? [basic("null")] : [])]);
}

// Another member that differs from this one far inside, so that the comparison has equal parts to go through.
function near(draw, one, hidden) {
    if (one.kind === 6) {
        return union([...one.members.slice(1), near(draw, one.members[0], hidden)]);
    }
    if (one.kind === null || !one.parts?.length || draw.below(5) === 0) {
        return type(draw, 1, hidden);
    }
    const at = one.name === "Table" ? 1 : draw.below(one.parts.length);
    return {
        ...one,
        key: undefined,
        parts: one.parts.map((part, i) =>
            i === at ? near(draw, part, hidden || one.name === "Key" || one.name === "Pair") : part,
        ),
    };
}

function text(type, draw) {
    const inner = part => text(part, draw),
        one = part => (part.kind === 6 || called(part) ? "(" + inner(part) + ")" : inner(part));
    if (type.kind === 0 || type.kind === null) {
        return type.name;
    }
    if (type.kind === 1 || type.kind === 2) {
        // The outer brackets come first.
        let element = type,
            brackets = "";
        for (; element.kind === 1 || element.kind === 2; element = element.parts[0]) {
            brackets += `[${element.length ?? ""}]`;
        }
        return one(element) + brackets;
    }
    if (type.kind === 4) {
        return "{ " + draw.mixed(type.names.map((name, i) => `${name}: ${inner(type.parts[i])}`)).join(", ") + " }";
    }
    if (type.kind === 5) {
        return type.name === "Vec" ? `Vec<${type.value}>` : `${type.name}<${type.parts.map(inner).join(", ")}>`;
    }
    return draw.mixed(type.members).map(one).join(" | ");
}

// Each union in `ways` texts. In some programs other types come first, which the compiler then has numbered before.
export function* programs(count, ways) {
    for (let seed = 1; seed <= count; seed += 1) {
        const draw = new Draw(seed),
            far = () => type(draw, 2, true);
        const first = draw.below(2) === 0 ? type(draw, 3, false) : nominal("Pair", [far(), far()]);
        const members = [
            first,
            near(draw, first, false),
            near(draw, first, false),
            ...(draw.below(2) === 0 ? [type(draw, 2, false)] : []),
        ];
        const whole = union(members);
        if (whole.kind !== 6) {
            continue;
        }
        const order = shown(whole) ? ordered(whole) : null;
        const last = order ?? whole.members.filter(row => !absence(row));
        if (last.length < 2) {
            continue;
        }
        yield {
            name: `seed ${seed}`,
            finding: order === null ? "AST02 Its members " : null,
            texts: Array.from({ length: ways }, () => {
                const before =
                    draw.below(2) === 0
                        ? ""
                        : draw
                              .mixed(whole.members)
                              .map((row, i) => `function use${i}(x: (${text(row, draw)})[]): void {}\n`)
                              .join("");
                const checks =
                    order === null
                        ? ""
                        : draw.mixed(order.map((row, i) => `    at<${text(row, draw)}>(union, ${i});\n`)).join("");
                return `${head}${before}type Whole = ${text(whole, draw)};
function check(union: TypeAst): boolean {
    whole(union, ${last.length}, ${whole.members.some(absence)});
${checks}    return true;
}
export const right: boolean = comptime(check(ast<Whole>()));`;
            }),
        };
    }
}
