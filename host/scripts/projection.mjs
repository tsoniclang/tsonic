import { take, release } from "./plan.mjs";

const word = (name, type = "uint64") => ({ name, type });
const output = () => [
    { name: "target", type: "mut<Slice<uint8>>", range: "exclusive", count: "capacity" },
    word("capacity")
];

function wire(arg) {
    if (!arg.span) return [word(arg.id, arg.kind === "boolean" ? "uint8" : arg.kind)];
    const count = arg.id + "Length";
    const mutable = arg.mode === "mut";
    const type = mutable ? "mut<Slice<uint8>>" : "Slice<uint8>";
    return [{ name: arg.id, type, range: mutable ? "exclusive" : "read", count }, word(count)];
}

function projection(name, symbol, inputs, initialized) {
    return { name, symbol, inputs, initialized, convention: "system", result: "uint32",
        fails: false, reenters: false, retains: false };
}

function operation(row, i) {
    const inputs = [...row.inputs.flatMap(wire), ...output()];
    const initialized = { 2: 24, 3: 0, 4: 0 };
    if (row.result.width === null) initialized[1] = 24;
    else initialized[0] = row.capacity;
    return projection("entry" + i, row.symbol, inputs, initialized);
}

function declaration(row) {
    const params = row.inputs.map(arg => arg.name + ": " + arg.type);
    return "export declare function " + row.name + "(" + params.join(", ") + "): " + row.result + ";";
}

function rules(row, archives) {
    const facts = { fails: row.fails, reenters: row.reenters, thread: "any", requires: "nothing" };
    if (row.runtime) {
        const inputs = row.inputs.map(() => ({ escapes: "no" }));
        return { ...facts, inputs, runtime: row.runtime, ends: false };
    }
    const inputs = row.inputs.map(arg => {
        if (!arg.range) return {};
        const byteCount = row.inputs.findIndex(value => value.name === arg.count);
        if (byteCount < 0) throw Error("Unknown byte count " + arg.count);
        const input = { escapes: "no", byteCount };
        if (arg.range === "exclusive") input.writes = ["contents", "none"];
        return input;
    });
    const requires = { text: "Call the matching service with stable, disjoint initialized spans and exact counts." };
    const foreign = { symbol: row.symbol, abi: row.convention, archives };
    return { ...facts, requires, foreign, inputs };
}

function add(files, module, rows, archives) {
    files.set(module + ".ts", rows.map(declaration).join("\n") + "\n");
    const table = Object.fromEntries(rows.map(row => [row.name, rules(row, archives)]));
    files.set(module + ".rules.json", "{\n" +
        Object.entries(table).map(([name, rule]) => '    "' + name + '": ' + JSON.stringify(rule)).join(",\n") +
        "\n}\n");
}

export function project(files, rows, info, options) {
    const archives = options.archives ?? {
        linux: "lib/linux/libtsonic_host.a", macos: "lib/macos/libtsonic_host.a"
    };
    const calls = rows.map(operation);
    const ticket = [word("slot"), word("turn")];
    const takeRow = projection("take", take, [...ticket, ...output()], { 0: "capacity", 3: 0, 4: 0 });
    const releaseRow = projection("release", release, ticket, {});
    const groups = new Map([["src/host/wire/tickets", [takeRow, releaseRow]]]);
    for (let i = 0; i < calls.length; i += 12) groups.set("src/host/wire/group" + i / 12, calls.slice(i, i + 12));
    const bindings = [];
    for (const [module, group] of groups) {
        add(files, module, group, archives);
        for (const row of group) bindings.push({ module: module + ".ts", ...row });
    }
    const restore = {
        name: "raise", runtime: "failure.host", result: "never", fails: true, reenters: false,
        inputs: [word("kind", "uint32 | null"), word("code", "int32 | string | null"),
            word("message", "string"), word("place", "string")]
    };
    const stop = { name: "stop", runtime: "failure.damaged", result: "never", fails: false, reenters: false,
        inputs: [word("message", "string")] };
    add(files, "src/host/wire/failure", [restore, stop]);
    const facts = { archives, bindings,
        restore: { module: "src/host/wire/failure.ts", ...restore, kinds: info.names, absent: 0xffffffff } };
    return facts;
}
