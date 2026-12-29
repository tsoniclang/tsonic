import { BasicType, FunctionAst, ListType, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
// A document contains one record. Each list item repeats its field's tag.
type XmlCode = { text: string, types: TypeReference[] };

function xmlText(s: string): string {
    let out = "";
    for (const scalar of s) {
        const c = scalar.code;
        if (c === 38) out += "&amp;";
        else if (c === 60) out += "&lt;";
        else if (c === 62) out += "&gt;";
        else if (c === 34) out += "&quot;";
        else if (c === 39) out += "&apos;";
        else if (c === 13) out += "&#13;";
        else if ((c < 32 && c !== 9 && c !== 10) || c === 65534 || c === 65535) {
            throw new Error("invalid XML character");
        } else out += scalar;
    }
    return out;
}

function xmlName(name: string): void {
    let first = true;
    for (const scalar of name) {
        const c = scalar.code;
        const letter = c === 95 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
        if (!letter && (first || c < 48 || c > 57)) throw new Error("unsupported XML name");
        first = false;
    }
    if (first) throw new Error("empty XML name");
}

function wrapped(name: string, value: string): string {
    return "<" + name + ">" + value + "</" + name + ">";
}

function xmlScalar(n: string): string {
    if (n === "string") return "xmlText(x)";
    if (n === "boolean" || n === "int8" || n === "int16" || n === "int32" || n === "int64"
        || n === "uint8" || n === "uint16" || n === "uint32" || n === "uint64"
        || n === "float32" || n === "float64") return '`${x}`';
    throw new Error("unsupported XML scalar");
}

function xmlCode(t: TypeAst, root: boolean): XmlCode {
    let refs: TypeReference[] = [];
    let names: string[] = [];
    let body = "";
    if (is<RecordType>(t)) {
        let parts: string[] = [];
        for (const f of t.fields) {
            xmlName(f.name);
            const key = `XmlField${refs.len()}`;
            names.push(key);
            refs.push(f.type);
            parts.push(`element<${key}>("${f.name}",x.${f.name})`);
        }
        const inside = parts.len() === 0 ? '""' : parts.join(" + ");
        body = "return wrapped(tag," + inside + ");";
    } else if (root) throw new Error("expected XML record");
    else if (is<ListType>(t)) {
        refs.push(t.element);
        names.push("XmlItem");
        body = 'let out=""; for(const v of x) out+=element<XmlItem>(tag,v); return out;';
    } else if (is<BasicType>(t)) {
        body = "return wrapped(tag," + xmlScalar(t.name) + ");";
    } else throw new Error("unsupported XML node");
    const head = names.len() === 0 ? "" : "<" + names.join(",") + ">";
    return { text: head + "(tag,x) => {" + body + "}", types: move(refs) };
}

function element<T>(tag: string, x: T): string {
    const write = code<(tag: string, x: T) => string>(xmlCode(ast<T>(), false));
    return write(tag, x);
}

export function xml<T>(x: T): string {
    const write = code<(tag: string, x: T) => string>(xmlCode(ast<T>(), true));
    return write("root", x);
}
