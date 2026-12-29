// The retirement binding establishes the checked type for the whole package.
export function resourceTypes(options, entries, exports, manifest, read) {
    const map = new Map();
    const requests = [...(options.resources ?? [])].sort((a, b) =>
        Buffer.compare(Buffer.from(a.retire), Buffer.from(b.retire)),
    );
    for (const [index, request] of requests.entries()) {
        const root = entries.get(request.retire);
        const call = exports.get(request.retire);
        const input = root?.inputs[0];
        if (
            !call ||
            !input ||
            root.inputs.length !== 1 ||
            !["read", "owned"].includes(input.mode) ||
            call.task ||
            call.waits ||
            root.receiver ||
            read(root.result.type, request.retire).family !== "void"
        ) {
            throw Error("Expected a synchronous retirement root " + request.retire);
        }
        const type = read(input.type, request.retire);
        if (map.has(type.id) || type.family !== "nominal") {
            throw Error("Expected one nominal retirement per type");
        }
        const actual = call.types[0].replaceAll(" ", "");
        const consumes = input.mode === "owned";
        const binding = name => "crate::types::" + name;
        const matches = manifest.types.filter(
            item =>
                (item.kind ?? item.category) === "class" &&
                (consumes
                    ? actual === "tsonic_runtime::Owned<" + binding(item.name) + ">"
                    : actual.replace(/^&/, "") === binding(item.name)),
        );
        const [entry] = matches;
        if (matches.length !== 1 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(entry.name) || entry.name !== type.label) {
            throw Error(request.retire + " needs the public class binding for " + type.label);
        }
        if (typeof entry.nativeOwner !== "boolean") {
            throw Error(request.retire + " missing nativeOwner fact");
        }
        if (typeof type.implicit !== "boolean") {
            throw Error(request.retire + " missing implicit copy permission");
        }
        if (consumes && (type.implicit || entry.nativeOwner)) {
            throw Error(request.retire + " needs an owned class");
        }
        if (!type.implicit && call.fails) {
            throw Error(request.retire + " automatic retirement must not fail");
        }
        const { kind, code, message } = request.closed ?? {};
        if (typeof kind !== "string" || typeof message !== "string" || typeof code !== "string") {
            throw Error(request.retire + " missing closed-resource failure");
        }
        map.set(type.id, {
            kind: "resource",
            width: 16,
            span: true,
            label: type.label,
            index,
            module: request.retire.slice(0, request.retire.lastIndexOf(".")),
            binding: binding(entry.name),
            nativeOwner: entry.nativeOwner,
            implicit: type.implicit,
            consumes,
            table: "OWNERS_" + index,
            retire: request.retire,
            closed: { kind, code, message },
        });
    }
    return map;
}

function lookup(arg, call, table) {
    return [
        "match " + call + " {",
        "    Ok(value) => value,",
        "    Err(CLOSED) => return closed_" + table.index + '(output, "' + arg.key + '"),',
        "    Err(status) => return Err(status),",
        "};",
    ].join("\n");
}

export function retirementArgument(token, rust, name) {
    if (token.nativeOwner) {
        return name + ".get()";
    }
    return rust.startsWith("&") ? "&" + name : name;
}

export function resourceInput(row, arg) {
    const token = arg.kind === "resource" ? arg : arg.item;
    const actual = arg.rust.replaceAll(" ", "");
    const closing = row.key === token.retire;
    if (arg.mode !== (closing && token.consumes ? "owned" : "read")) {
        throw Error(row.key + " requires a borrowed resource");
    }
    const name = arg.id + "_owner";
    const id = arg.id;
    if (arg.kind === "resource") {
        const method = closing ? ".retire" : ".acquire";
        const call = token.table + method + "(Token::read(" + id + ")?)";
        const prepare = ["let " + name + " = " + lookup(row, call, token)];
        if (closing && token.consumes) {
            return { prepare, expression: name, mode: "read" };
        }
        const guarded = token.nativeOwner || token.consumes;
        if (actual === "&" + token.binding || (!guarded && actual === token.binding)) {
            if (closing) {
                return { prepare, expression: retirementArgument(token, actual, name) };
            }
            const suffix = guarded ? ".get()" : actual === token.binding ? ".clone()" : "";
            return { prepare, expression: name + ".get()?" + suffix };
        }
    } else if (token.implicit && !token.nativeOwner && arg.kind === "slice" && actual === "&[" + token.binding + "]") {
        const call = token.table + ".acquire_many(" + id + ")";
        return { prepare: ["let " + name + " = " + lookup(row, call, token)], expression: name + ".1.as_slice()" };
    }
    throw Error(row.key + " unsupported owner projection " + actual);
}

function literal(text) {
    return 'b"' + [...Buffer.from(text)].map(byte => "\\x" + byte.toString(16).padStart(2, "0")).join("") + '"';
}

export function resourceDefinitions(resources, info) {
    const lines = ["const KINDS: u64 = " + resources.length + ";"];
    for (const owner of resources) {
        const { kind, code, message } = owner.closed;
        const ordinal = info?.names.indexOf(kind) ?? -1;
        if (ordinal < 0) {
            throw Error(owner.retire + " invalid failure kind " + kind);
        }
        const storage = owner.nativeOwner
            ? "tsonic_runtime::Owned<tsonic_runtime::Native<" + owner.binding + ">>"
            : owner.consumes
              ? "tsonic_runtime::Owned<" + owner.binding + ">"
              : owner.binding;
        lines.push(
            "static " + owner.table + ": Owners<" + storage + "> = Owners::new(" + owner.index + ");",
            "fn closed_" + owner.index + "(output: &mut [u8], place: &str) -> Checked<u32> {",
            "    let mut bytes = " + ordinal + "u32.to_le_bytes().to_vec();",
            "    bytes.extend_from_slice(&" + info.text + "u32.to_le_bytes());",
            "    append(&mut bytes, " + literal(code) + ")?;",
            "    append(&mut bytes, " + literal(message) + ")?;",
            "    append(&mut bytes, place.as_bytes())?;",
            "    publish(output, bytes, 2)",
            "}",
        );
    }
    return lines.join("\n");
}

export function tokenClass(type, local, retire) {
    const release = type.implicit
        ? []
        : [
              "    @" + local("drop"),
              "    release(this: mut<" + type.label + ">): void {",
              "        " + retire + "(this);",
              "    }",
          ];
    return [
        "export class " + type.label + (type.implicit ? " implements " + local("ImplicitlyCopyable") : "") + " {",
        "    readonly slot: uint64;",
        "    readonly turn: uint64;",
        "    constructor(slot: uint64, turn: uint64) {",
        "        this.slot = slot;",
        "        this.turn = turn;",
        "    }",
        ...release,
        "}",
        "",
    ].join("\n");
}
