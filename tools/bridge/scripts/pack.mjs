// A fixed payload writes straight into the borrowed reply, even inside a record.
export const packet = `enum Packet<'a> {
    Fixed(&'a mut [u8], usize),
    Variable(Vec<u8>),
}

impl Packet<'_> {
    fn put(&mut self, bytes: &[u8]) -> Checked<()> {
        match self {
            Self::Fixed(target, at) => {
                let end = at.checked_add(bytes.len()).ok_or(INTERNAL)?;
                target.get_mut(*at..end).ok_or(INTERNAL)?.copy_from_slice(bytes);
                *at = end;
            }
            Self::Variable(target) => {
                target.try_reserve(bytes.len()).map_err(|_| INTERNAL)?;
                target.extend_from_slice(bytes);
            }
        }
        Ok(())
    }

    fn padding(&mut self, length: usize) -> Checked<()> {
        match self {
            Self::Fixed(target, at) => {
                *at = at.checked_add(length).filter(|end| *end <= target.len()).ok_or(INTERNAL)?;
            }
            Self::Variable(target) => {
                let end = target.len().checked_add(length).ok_or(INTERNAL)?;
                target.try_reserve(length).map_err(|_| INTERNAL)?;
                target.resize(end, 0);
            }
        }
        Ok(())
    }
}`;

function variant(type, arm, depth) {
    const part = "field" + depth;
    let pattern = "None";
    if (arm.value) {
        pattern = arm.variant + "(" + part + ")";
        if (type.none >= 0) {
            pattern = "Some(" + pattern + ")";
        }
    }
    const body = ["packet.put(&" + arm.tag + "u32.to_le_bytes())?;"];
    if (arm.value) {
        body.push(...encode(arm.value, part, depth + 1));
    }
    if (arm.padding) {
        body.push("packet.padding(" + arm.padding + ")?;");
    }
    return [pattern + " => {", ...indent(body), "},"];
}

function encode(type, value, depth) {
    const child = "part" + depth;
    const sequence = "element" + depth;
    switch (type.kind) {
        case "resource":
            return [
                "let key = pending.insert(&" + type.table + ", " + value + ".clone(), cancel_" + type.index + ")?;",
                "packet.put(&key.slot.to_le_bytes())?;",
                "packet.put(&key.turn.to_le_bytes())?;",
            ];
        case "boolean":
            return ["packet.put(&[u8::from(*" + value + ")])?;"];
        case "string":
        case "bytes": {
            const bytes = type.kind === "string" ? value + ".as_str().as_bytes()" : value + ".as_slice()";
            return [count(bytes), "packet.put(" + bytes + ")?;"];
        }
        case "list":
        case "fixed": {
            const body = encode(type.item, sequence, depth + 1);
            const head = type.kind === "list" ? [count(value)] : [];
            return [...head, "for " + sequence + " in " + value + ".iter() {", ...indent(body), "}"];
        }
        case "union":
            return ["match " + value + " {", ...indent(type.cases.flatMap(arm => variant(type, arm, depth))), "}"];
        case "optional": {
            const body = encode(type.item, child, depth + 1);
            return [
                "if let Some(" + child + ") = " + value + ".as_ref() {",
                "    packet.put(&" + type.some + "u32.to_le_bytes())?;",
                ...indent(body),
                "} else {",
                "    packet.put(&" + type.none + "u32.to_le_bytes())?;",
                ...(type.item.width ? ["    packet.padding(" + type.item.width + ")?;"] : []),
                "}",
            ];
        }
        case "record":
            return type.fields.flatMap(field => encode(field.value, value + ".get_" + field.name + "()", depth + 1));
        default:
            return ["packet.put(&" + value + ".to_le_bytes())?;"];
    }
}

function indent(body) {
    return body.map(line => "    " + line);
}

function count(expr) {
    return "packet.put(&u64::try_from(" + expr + ".len()).map_err(|_| INTERNAL)?.to_le_bytes())?;";
}

export function packed(type) {
    const body = encode(type, "(&value)", 0);
    if (type.width === null) {
        return [
            ...(type.owners ? ["let mut pending = Batch::<0>::new();"] : []),
            "let mut packet = Packet::Variable(Vec::new());",
            ...body,
            "let Packet::Variable(bytes) = packet else { return Err(INTERNAL) };",
            type.owners ? "offer(output, bytes, 1, Some(pending))" : "publish(output, bytes, 1)",
        ];
    }
    return [
        ...(type.fixedOwners ? ["let mut pending = Batch::<" + type.fixedOwners + ">::new();"] : []),
        "output.fill(0);",
        "let mut packet = Packet::Fixed(output, 0);",
        ...body,
        "if !matches!(packet, Packet::Fixed(_, " + type.width + ")) { return Err(INTERNAL); }",
        ...(type.fixedOwners ? ["pending.commit();"] : []),
        "Ok(0)",
    ];
}

export function composite(type) {
    return ["optional", "record", "fixed", "list", "union"].includes(type.kind);
}
