// The source parameter supplies one complete span. Only a decoded temporary may be borrowed.
export const inputReader = `struct Input<'a>(&'a [u8]);

impl<'a> Input<'a> {
    fn take(&mut self, n: usize) -> Checked<&'a [u8]> {
        let (head, tail) = self.0.split_at_checked(n).ok_or(BAD)?;
        self.0 = tail;
        Ok(head)
    }

    fn word<const N: usize>(&mut self) -> Checked<[u8; N]> {
        self.take(N)?.try_into().map_err(|_| BAD)
    }

    fn count(&mut self, minimum: usize) -> Checked<usize> {
        let n = u32::try_from(u64::from_le_bytes(self.word()?)).map_err(|_| BAD)?;
        let size = usize::try_from(n).map_err(|_| BAD)?;
        if size.checked_mul(minimum).ok_or(BAD)? > self.0.len() { return Err(BAD); }
        Ok(size)
    }

    fn bytes(&mut self) -> Checked<&'a [u8]> {
        let size = self.count(1)?;
        self.take(size)
    }

    fn text(&mut self) -> Checked<tsonic_runtime::Text> {
        let value = std::str::from_utf8(self.bytes()?).map_err(|_| BAD)?;
        Ok(tsonic_runtime::Text::from(value))
    }

    fn flag(&mut self) -> Checked<bool> {
        match self.word::<1>()? {
            [0] => Ok(false),
            [1] => Ok(true),
            _ => Err(BAD),
        }
    }

    fn padding(&mut self, n: usize) -> Checked<()> {
        if self.take(n)?.iter().any(|b| *b != 0) { return Err(BAD); }
        Ok(())
    }

    fn list<T>(&mut self, count: usize, mut read: impl FnMut(&mut Self) -> Checked<T>) -> Checked<Vec<T>> {
        let mut values = Vec::new();
        for _ in 0..count {
            let item = read(self)?;
            values.try_reserve(1).map_err(|_| INTERNAL)?;
            values.push(item);
        }
        Ok(values)
    }
}`;

function minimum(type) {
    if (type.width !== null) {
        return type.width;
    }
    if (type.kind === "record") {
        return type.fields.reduce((n, field) => n + minimum(field.value), 0);
    }
    if (type.kind === "fixed") {
        return type.extent * minimum(type.item);
    }
    if (type.kind === "optional" || type.kind === "union") {
        return 4;
    }
    return 8;
}

function owning(type) {
    switch (type.kind) {
        case "string":
            return "tsonic_runtime::Text";
        case "bytes":
            return "Vec<u8>";
        case "boolean":
            return "bool";
        case "record":
            return type.binding;
        case "union":
            return type.none < 0 ? type.binding : "Option<" + type.binding + ">";
        case "optional":
            return "Option<" + owning(type.item) + ">";
        case "fixed":
            return "[" + owning(type.item) + ";" + type.extent + "]";
        case "slice":
        case "list":
            return "Vec<" + owning(type.item) + ">";
        default:
            return type.rs;
    }
}

function alternative(type, arm) {
    let value = "None";
    if (arm.value) {
        value = arm.variant + "(" + decode(arm.value) + ")";
        if (type.none >= 0) {
            value = "Some(" + value + ")";
        }
    }
    if (arm.padding) {
        value = "{ let item = " + value + "; input.padding(" + arm.padding + ")?; item }";
    }
    return arm.tag + " => " + value + ", ";
}

function decode(type) {
    switch (type.kind) {
        case "string":
            return "input.text()?";
        case "bytes":
            return "input.bytes()?.to_vec()";
        case "boolean":
            return "input.flag()?";
        case "record":
            return type.binding + "::new(" + type.fields.map(field => decode(field.value)).join(", ") + ")";
        case "union":
            return (
                "match u32::from_le_bytes(input.word()?) { " +
                type.cases.map(arm => alternative(type, arm)).join("") +
                "_ => return Err(BAD) }"
            );
        case "optional": {
            const padding = type.item.width ? "input.padding(" + type.item.width + ")?; " : "";
            return (
                "match u32::from_le_bytes(input.word()?) { " +
                type.none +
                " => { " +
                padding +
                "None }, " +
                type.some +
                " => Some(" +
                decode(type.item) +
                "), _ => return Err(BAD) }"
            );
        }
        case "slice":
        case "list":
        case "fixed": {
            const count = type.kind === "fixed" ? type.extent : "input.count(" + minimum(type.item) + ")?";
            const fixed = type.kind === "fixed" ? ".try_into().map_err(|_| BAD)?" : "";
            return "{ let n = " + count + "; input.list(n, |input| Ok(" + decode(type.item) + "))?" + fixed + " }";
        }
        default:
            return type.rs + "::from_le_bytes(input.word()?)";
    }
}

export function decodedInput(arg) {
    const expected = owning(arg);
    const actual = arg.rust.replaceAll(" ", "");
    const name = arg.id + "_value";
    let expression;
    if (actual === expected) {
        expression = name;
    } else if (arg.mode === "read" && actual === "&" + expected) {
        expression = "&" + name;
    } else if (arg.mode === "read" && arg.kind === "slice" && actual === "&[" + owning(arg.item) + "]") {
        expression = name + ".as_slice()";
    } else if (arg.mode === "read" && arg.kind === "optional" && actual === "Option<&" + owning(arg.item) + ">") {
        expression = name + ".as_ref()";
    } else {
        throw Error(arg.name + " missing checked conversion to " + arg.rust);
    }
    return {
        expression,
        prepare: [
            "let " + name + ": " + expected + " = {",
            "    let mut input = Input(" + arg.id + ");",
            "    let decoded = " + decode(arg) + ";",
            "    if !input.0.is_empty() { return Err(BAD); }",
            "    decoded",
            "};",
        ],
    };
}
