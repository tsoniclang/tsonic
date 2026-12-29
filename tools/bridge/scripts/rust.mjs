import { pending, cancel } from "./pending.mjs";
import { resourceDefinitions } from "./resources.mjs";
import { owners, publishOwner } from "./owners.mjs";
import { inputReader } from "./input.mjs";
import { packet, packed, composite } from "./pack.mjs";
import { append, exported, failure, service } from "./service.mjs";

function success(result) {
    if (result.kind === "never") {
        return [];
    }
    if (result.kind === "resource") {
        return publishOwner(result);
    }
    if (composite(result)) {
        return packed(result);
    }
    if (result.span) {
        return [
            "let mut bytes = Vec::new();",
            "append(&mut bytes, " + (result.kind === "string" ? "value.as_str().as_bytes()" : "&value") + ")?;",
            "publish(output, bytes, 1)",
        ];
    }
    const lines = ["output.fill(0);"];
    if (result.kind === "boolean") {
        lines.push("output[0] = u8::from(value);");
    } else if (result.width) {
        lines.push("output[.." + result.width + "].copy_from_slice(&value.to_le_bytes());");
    }
    lines.push("Ok(0)");
    return lines;
}

function invoke(row) {
    const call = row.call + "(" + row.inputs.map(arg => arg.expression).join(", ") + ")";
    if (row.result.kind === "never") {
        if (!row.fails) {
            return ["match " + call + " {}"];
        }
        return [
            "match " + call + " {",
            "    Ok(value) => match value {},",
            "    Err(error) => failure(output, error),",
            "}",
        ];
    }
    const pattern = row.result.kind === "void" ? "()" : "value";
    if (!row.fails) {
        return ["let " + pattern + " = " + call + ";"];
    }
    return [
        "let " + pattern + " = match " + call + " {",
        "    Ok(value) => value,",
        "    Err(error) => return failure(output, error),",
        "};",
    ];
}

function rustExport(row, i) {
    const params = [],
        spans = [[], []],
        names = [[], []];
    for (const arg of row.inputs) {
        if (arg.span) {
            const group = arg.mode === "mut" ? 1 : 0;
            params.push(arg.id + (group ? ": *mut u8" : ": *const u8"), arg.id + "_size: u64");
            spans[group].push("(" + arg.id + ", " + arg.id + "_size)");
            names[group].push(arg.id);
        } else {
            params.push(arg.id + ": " + arg.rs);
        }
    }
    params.push("target: *mut u8", "count: u64");
    const groups = values => values.map(list => "[" + list.join(", ") + "]").join(", ");
    const lines = [...row.inputs.flatMap(arg => arg.prepare ?? []), ...invoke(row), ...success(row.result)];
    return exported(row.symbol, "entry_" + i + "(" + params.join(", ") + ")", [
        "if count != " + row.capacity + " { return Err(BAD); }",
        "transfer(" + groups(spans) + ", target, count, |" + groups(names) + ", output| {",
        ...lines.map(line => "    " + line),
        "})",
    ]);
}

export function rust(files, operations, info, symbols, resources) {
    const guarded = operations.some(row => row.result.owners);
    const top = [service(symbols, guarded)];
    if (guarded || operations.some(row => row.result.fixedOwners)) {
        top.push(pending, ...resources.map(item => cancel(item, operations)));
    }
    if (operations.some(row => row.inputs.some(arg => arg.prepare))) {
        top.push(inputReader);
    }
    if (operations.some(row => composite(row.result))) {
        top.push(packet);
    }
    const fails = operations.some(row => row.fails);
    if (fails || resources.length || operations.some(row => row.result.span && !composite(row.result))) {
        top.push(append);
    }
    if (fails) {
        top.push(failure(info));
    }
    if (resources.length) {
        top.push(owners, resourceDefinitions(resources, info));
    }
    const width = 16;
    for (let start = 0; start < operations.length; start += width) {
        const file = "entries_" + start + ".rs";
        const chunk = operations.slice(start, start + width);
        const items = chunk.map((row, i) => rustExport(row, i + start));
        files.set("rust/" + file, items.join("\n\n") + "\n");
        top.push('include!("' + file + '");');
    }
    files.set("rust/host.rs", top.join("\n\n") + "\n");
}
