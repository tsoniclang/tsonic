import { BasicType, ExpressionAst, FieldRead, FunctionAst, InputRead, OperationAst, TypeAst, TypeReference, WrittenValue } from "common:ast";
import { fromCode, isEmpty } from "common:text";
// The table has one flat column per leaf. A dot separates field names.
export type SqlValue = int32 | boolean | string;
export type Query = { text: string, values: SqlValue[] };
type SqlCode = { text: string, types: TypeReference[] };

function prefix(s: string): string {
    let out = "";
    for (const scalar of s) {
        const c = scalar.code;
        if (c === 33 || c === 37 || c === 95) out += "!";
        out += scalar;
    }
    return out + "%";
}

// Quote a string in Tsonic source. SQL always receives a bound value.
function sourceString(s: string): string {
    let out = '"';
    for (const scalar of s) {
        const c = scalar.code;
        if (c === 34) out += '\\"';
        else if (c === 92) out += "\\\\";
        else if (c < 32 || c === 8232 || c === 8233) {
            // Emit a Unicode escape, also for a zero followed by a digit.
            let n = c;
            let digits = "";
            while (true) {
                const d = n % 16;
                digits = (fromCode(d < 10 ? 48 + d : 87 + d) ?? "") + digits;
                n = n / 16;
                if (n === 0) break;
            }
            out += "\\u{" + digits + "}";
        } else out += scalar;
    }
    return out + '"';
}

function columnPath(e: ExpressionAst, input: uint32): string {
    if (is<InputRead>(e)) {
        if (e.position !== input) throw new Error("wrong input");
        return "";
    }
    if (!is<FieldRead>(e)) throw new Error("expected field path");
    const parent = columnPath(e.object, input);
    return parent.isEmpty() ? e.name : parent + "." + e.name;
}

function column(e: ExpressionAst): string {
    if (!is<FieldRead>(e)) throw new Error("expected column");
    return '"' + columnPath(e, 0) + '"';
}

function valueKind(t: TypeAst): string {
    if (is<BasicType>(t)) {
        if (t.name === "int32" || t.name === "string" || t.name === "boolean" || t.name === "null") return t.name;
    }
    throw new Error("unsupported SQL type");
}

function kindOf(e: ExpressionAst): string {
    if (is<FieldRead>(e)) return valueKind(ast(e.type));
    if (is<WrittenValue>(e)) return valueKind(ast(e.type));
    throw new Error("expected field or literal");
}

function argument(e: ExpressionAst): string {
    if (is<FieldRead>(e)) return "p." + columnPath(e, 1);
    if (!is<WrittenValue>(e)) throw new Error("expected parameter");
    const k = kindOf(e);
    if (k === "int32") return "int32(" + e.text + ")";
    if (k === "string") return sourceString(e.text);
    if (k === "boolean") return e.text;
    throw new Error("unsupported parameter");
}

function comparison(name: string): string {
    if (name === "equal") return "=";
    if (name === "different") return "<>";
    if (name === "less") return "<";
    if (name === "lessOrEqual") return "<=";
    if (name === "greater") return ">";
    if (name === "greaterOrEqual") return ">=";
    throw new Error("unsupported SQL operation");
}

function condition(e: ExpressionAst, args: mut<string[]>): string {
    if (!is<OperationAst>(e)) throw new Error("expected SQL operation");
    const name = e.name;
    if (name === "not") return "(NOT " + condition(e.inputs[0], args) + ")";
    if (name === "and" || name === "or") {
        const a = condition(e.inputs[0], args);
        const b = condition(e.inputs[1], args);
        return "(" + a + (name === "and" ? " AND " : " OR ") + b + ")";
    }
    const op = name === "startsWith" ? "LIKE" : comparison(name);
    const left: borrow<ExpressionAst> = e.inputs[0];
    const right: borrow<ExpressionAst> = e.inputs[1];
    const field = column(left);
    const k = kindOf(right);
    if (k === "null") {
        if (op === "=") return field + " IS NULL";
        if (op === "<>") return field + " IS NOT NULL";
        throw new Error("bad null comparison");
    }
    if (kindOf(left) !== k) throw new Error("different SQL types");
    const value = argument(right);
    if (op === "LIKE") {
        if (k !== "string") throw new Error("expected text");
        args.push("prefix(" + value + ")");
        return field + " LIKE ? ESCAPE '!'";
    }
    args.push(value);
    return field + " " + op + " ?";
}

function query(test: FunctionAst): SqlCode {
    let args: string[] = [];
    const sql = condition(test.result, args);
    let text = test.inputs.len() === 1 ? "() => {" : "(p) => {";
    text += "let a:SqlValue[]=[];";
    for (const arg of args) text += "a.push(" + arg + ");";
    text += "return { text:" + sourceString(sql) + ", values:move(a) };}";
    return { text: text, types: [] };
}

export function where<Row>(test: ast<(row: Row) => boolean>): Query {
    const build = code<() => Query>(query(test));
    return build();
}

export function where<Row, P>(p: P, test: ast<(row: Row, p: P) => boolean>): Query {
    const build = code<(p: P) => Query>(query(test));
    return build(p);
}
