import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// The number that these bits mean.
export function floatValue({ high, low, single }) {
    const view = new DataView(new ArrayBuffer(8));
    if (single) {
        view.setUint32(0, low);
        return view.getFloat32(0);
    }
    view.setUint32(0, high);
    view.setUint32(4, low);
    return view.getFloat64(0);
}
export function integerValue({ high, low, signed }) {
    const bits = (BigInt(high) << 32n) | BigInt(low);
    return signed ? BigInt.asIntN(64, bits) : bits;
}

// Reads many texts at once, because the parser is a program of its own.
export function parsed(texts) {
    const child = spawnSync("python3", ["-I", fileURLToPath(new URL("shape.py", import.meta.url))], {
        input: JSON.stringify(texts),
        encoding: "utf8",
        maxBuffer: 1 << 30,
    });
    if (child.status !== 0) {
        throw new Error(child.stderr);
    }
    return JSON.parse(child.stdout);
}

// The bindings that an expression names. The printer writes the others as `_`.
function namedBindings(row, found = new Set()) {
    if (Array.isArray(row)) {
        row.forEach(item => namedBindings(item, found));
    } else if (row !== null && typeof row === "object") {
        if (row.kind === "reference") {
            found.add(row.binding);
        }
        Object.values(row).forEach(item => namedBindings(item, found));
    }
    return found;
}

// What `shape.py` has to give for these items.
export function expected(items) {
    let count = 0;
    const named = namedBindings(items),
        numbers = new Map(),
        declare = binding => {
            numbers.set(binding, count);
            return count++;
        };
    const name = binding => numbers.get(binding);
    const bytes = value => {
        const view = new DataView(new ArrayBuffer(8));
        view.setFloat64(0, value);
        return Buffer.from(view.buffer).toString("hex");
    };

    function expression(row) {
        switch (row.kind) {
            case "reference":
                return name(row.binding);
            case "intrinsic":
                return row.name;
            case "text":
            case "truth":
                return { value: row.value };
            case "integer":
                return { integer: String(integerValue(row)) };
            case "float":
                return { float: bytes(floatValue(row)) };
            case "unary": {
                // `-` before a number and a negative number are the same text.
                const { kind, high, low, single } = row.operand,
                    positive =
                        kind === "float"
                            ? (single ? low : high) < 0x80000000
                            : kind === "integer" && integerValue(row.operand) >= 0n;
                if (row.operator !== "-" || !positive) {
                    return [row.operator, expression(row.operand)];
                }
                return kind === "integer"
                    ? { integer: String(-integerValue(row.operand)) }
                    : expression({ ...row.operand, [single ? "low" : "high"]: (single ? low : high) + 0x80000000 });
            }
            case "binary":
                return [row.operator, expression(row.left), expression(row.right)];
            case "choice":
                return ["choice", ...[row.test, row.yes, row.no].map(expression)];
            case "invoke":
                return ["call", expression(row.callee), row.inputs.map(expression)];
        }
    }
    const maybe = row => (row === null ? null : expression(row));
    // A declaration with neither an initializer nor a reference has no effect.
    // Assignment targets count as references, including those inside a nested block.
    const block = rows =>
        rows.filter(row => row.kind !== "variable" || row.value !== null || named.has(row.binding)).map(statement);
    function statement(row) {
        switch (row.kind) {
            case "variable": {
                const value = maybe(row.value);
                if (value !== null && !named.has(row.binding)) {
                    return ["evaluate", false, value];
                }
                return ["var", declare(row.binding), row.type, value];
            }
            case "assign":
                return ["assign", expression(row.target), expression(row.value)];
            case "evaluate":
                return ["evaluate", row.used, expression(row.value)];
            case "return":
                return ["return", maybe(row.value)];
            case "raise":
                return ["raise", expression(row.value)];
            case "if":
                return ["if", expression(row.test), block(row.yes), block(row.no ?? [])];
            case "while":
                return ["while", row.test?.value === true ? null : maybe(row.test), block(row.body)];
            case "jump":
                return ["jump", row.out];
            case "protect": {
                const body = block(row.body);
                return ["try", body, named.has(row.error) ? declare(row.error) : null, block(row.handler)];
            }
        }
    }
    // The first import from a module fixes its place in the header.
    const modules = new Map();
    const declarations = [];
    for (const row of items) {
        if (row.kind !== "import") {
            declarations.push(row);
        } else {
            if (!modules.has(row.module)) {
                modules.set(row.module, []);
            }
            modules.get(row.module).push(row);
        }
    }
    const ordered = [...Array.from(modules.values()).flat(), ...declarations];
    ordered.forEach(row => declare(row.binding));
    return ordered.map(row => {
        if (row.kind === "import") {
            return ["import", name(row.binding), row.module, spelled(row.name)];
        }
        if (row.kind === "constant") {
            return ["comptime", name(row.binding), row.type, expression(row.value)];
        }
        row.parameters.forEach(({ binding }) => declare(binding));
        return [
            "def",
            name(row.binding),
            row.parameters.map(({ convention, type }) => [convention, type]),
            row.error === null ? null : name(row.error),
            row.result,
            block(row.body),
        ];
    });
}

const spelled = name => (/^[a-z]+$/.test(name) && name !== "in" ? name : "QQ" + Buffer.from(name).toString("hex"));
