import {
    ArrayType,
    BasicType,
    ClassType,
    ConstructorAst,
    FunctionAst,
    ListType,
    RecordType,
    TypeAst,
    TypeReference,
    UnionType,
} from "common:ast";
import { Map } from "common:collections";
import { code as textCode, next as textNext, Position, end, fromCode, join, slice } from "common:text";
// Decimal tokens stay as text until the closed reader selects the number type.
function digit(c: uint32): boolean {
    return c >= 48 && c <= 57;
}

function hexDigit(n: uint32): string {
    return fromCode(n < 10 ? 48 + n : 87 + n) ?? "";
}

function quote(s: string): string {
    let out = '"';
    for (const scalar of s) {
        const c = scalar.code;
        if (c === 34) out += '\\"';
        else if (c === 92) out += "\\\\";
        else if (c === 10) out += "\\n";
        else if (c === 13) out += "\\r";
        else if (c === 9) out += "\\t";
        else if (c < 32) out += "\\u00" + hexDigit(c / 16) + hexDigit(c % 16);
        else out += scalar;
    }
    return out + '"';
}

function finiteNumber(s: string): string {
    if (s === "NaN" || s === "Infinity" || s === "-Infinity") throw new Error("nonfinite number");
    return s;
}

class Reader {
    source: string;
    at: Position;
    constructor(s: string) {
        this.source = s;
        this.at = s.start();
    }

    peek(): uint32 {
        return this.source.textCode(this.at) ?? 1114112;
    }

    take(this: mut<Reader>): uint32 {
        const c = this.peek();
        const next = this.source.textNext(this.at);
        if (next === null) throw new Error("unexpected end");
        this.at = next;
        return c;
    }

    space(this: mut<Reader>): void {
        while (true) {
            const c = this.peek();
            if (c !== 32 && c !== 9 && c !== 10 && c !== 13) return;
            this.take();
        }
    }

    expect(this: mut<Reader>, c: uint32): void {
        if (this.take() !== c) throw new Error("bad punctuation");
    }

    end(this: mut<Reader>): void {
        this.space();
        if (this.peek() !== 1114112) throw new Error("trailing input");
    }

    hex(this: mut<Reader>): uint32 {
        let n: uint32 = 0;
        for (let i = 0; i < 4; i += 1) {
            const c = this.take();
            n *= 16;
            if (digit(c)) n += c - 48;
            else if (c >= 97 && c <= 102) n += c - 87;
            else if (c >= 65 && c <= 70) n += c - 55;
            else throw new Error("bad hex");
        }
        return n;
    }

    escape(this: mut<Reader>): uint32 {
        const c = this.take();
        if (c === 34 || c === 47 || c === 92) return c;
        if (c === 98) return 8;
        if (c === 102) return 12;
        if (c === 110) return 10;
        if (c === 114) return 13;
        if (c === 116) return 9;
        if (c !== 117) throw new Error("bad escape");
        const h = this.hex();
        if (h < 55296 || h > 56319) return h;
        this.expect(92);
        this.expect(117);
        const l = this.hex();
        if (l < 56320 || l > 57343) throw new Error("bad surrogate");
        return 65536 + (h - 55296) * 1024 + l - 56320;
    }

    text(this: mut<Reader>): string {
        this.expect(34);
        let result = "";
        while (true) {
            let c = this.take();
            if (c === 34) return result;
            if (c < 32) throw new Error("unescaped control");
            if (c === 92) c = this.escape();
            const ch = fromCode(c);
            if (ch === null) throw new Error("bad surrogate");
            result += ch;
        }
    }

    digits(this: mut<Reader>): void {
        if (!digit(this.peek())) throw new Error("expected digit");
        while (digit(this.peek())) this.take();
    }

    number(this: mut<Reader>): void {
        if (this.peek() === 45) this.take();
        if (this.peek() === 48) this.take();
        else this.digits();
        if (this.peek() === 46) {
            this.take();
            this.digits();
        }
        if (this.peek() === 69 || this.peek() === 101) {
            this.take();
            if (this.peek() === 43 || this.peek() === 45) this.take();
            this.digits();
        }
    }

    // Save the original spelling of each child for its own typed reader.
    value(this: mut<Reader>): string {
        this.space();
        const start = this.at;
        const c = this.peek();
        if (c === 34) this.text();
        else if (c === 91) this.list();
        else if (c === 123) this.fields();
        else if (c === 110 || c === 116 || c === 102) {
            const word = c === 110 ? "null" : c === 116 ? "true" : "false";
            for (const letter of word) this.expect(letter.code);
        } else this.number();
        return this.source.slice(start, this.at);
    }

    list(this: mut<Reader>): string[] {
        this.expect(91);
        this.space();
        let parts: string[] = [];
        if (this.peek() !== 93) {
            while (true) {
                parts.push(this.value());
                this.space();
                if (this.peek() !== 44) break;
                this.take();
            }
        }
        this.expect(93);
        return move(parts);
    }

    fields(this: mut<Reader>): Map<string, string> {
        this.expect(123);
        this.space();
        let parts = new Map<string, string>();
        if (this.peek() !== 125) {
            while (true) {
                this.space();
                const name = this.text();
                if (parts.containsKey(name)) throw new Error("duplicate field");
                this.space();
                this.expect(58);
                const raw = this.value();
                parts.set(name, raw);
                this.space();
                if (this.peek() !== 44) break;
                this.take();
            }
        }
        this.expect(125);
        return move(parts);
    }
}

function token(source: string): string {
    let r = new Reader(source);
    const s = r.value();
    r.end();
    return s;
}

function stringValue(s: string): string {
    let r = new Reader(s);
    const v = r.text();
    r.end();
    return v;
}

function elements(s: string): string[] {
    let r = new Reader(s);
    const result = r.list();
    r.end();
    return move(result);
}

function members(s: string): Map<string, string> {
    let r = new Reader(s);
    const result = r.fields();
    r.end();
    return move(result);
}

type JsonCode = { text: string; types: TypeReference[] };

function basicName(n: string): boolean {
    return (
        n === "int8" ||
        n === "uint8" ||
        n === "int16" ||
        n === "uint16" ||
        n === "int32" ||
        n === "uint32" ||
        n === "int64" ||
        n === "uint64" ||
        n === "float32" ||
        n === "float64"
    );
}

function scalarBody(n: string, reading: boolean): string {
    if (n === "string") return reading ? "return stringValue(s);" : "return quote(x);";
    if (n === "null")
        return reading ? 'if(s!=="null") throw new Error("expected null"); return null;' : 'return "null";';
    if (n === "boolean")
        return reading
            ? 'if(s==="true") return true; if(s==="false") return false; throw new Error("expected boolean");'
            : 'return x?"true":"false";';
    if (!basicName(n)) throw new Error("unknown basic type");
    if (!reading) return "return finiteNumber(" + "`${x}`" + ");";
    return `const n=${n}.parse(s); if(n===null) throw new Error("expected ${n}"); return n;`;
}

function sequenceBody(t: ListType | ArrayType, reading: boolean): string {
    if (!reading) return 'let a:string[]=[]; for(const v of x) a.push(stringify<J0>(v)); return "["+a.join(",")+"]";';
    if (is<ListType>(t)) {
        return "let a:J0[]=[]; for(const v of elements(s)) a.push(parse<J0>(v)); return move(a);";
    }
    let parts: string[] = [];
    for (let i: uint32 = 0; i < t.length; i += 1) parts.push(`parse<J0>(a[${i}])`);
    return `const a=elements(s); if(a.len()!==${t.length}) throw new Error("array length"); return [${parts.join(",")}];`;
}

function mapBody(reading: boolean): string {
    // An array of pairs keeps integer and boolean keys distinct from strings.
    if (!reading)
        return 'let a:string[]=[]; for(const e of x) a.push("["+stringify<J0>(e.key)+","+stringify<J1>(e.value)+"]"); return "["+a.join(",")+"]";';
    return (
        'let m=new Map<J0,J1>(); for(const raw of elements(s)){ const p=elements(raw); if(p.len()!==2) throw new Error("expected pair"); ' +
        'const k=parse<J0>(p[0]); if(m.containsKey(k)) throw new Error("duplicate key"); m.set(k,parse<J1>(p[1])); } return move(m);'
    );
}

function unionBody(t: UnionType, reading: boolean): string {
    let body = "";
    if (t.absent) body = reading ? 'if(s==="null") return null;' : 'if(x===null) return "null";';
    for (let i: uint32 = 0; i < t.members.len(); i += 1) {
        if (reading) body += `try { return parse<J${i}>(s); } catch(e) {} `;
        else body += `if(is<J${i}>(x)) return stringify<J${i}>(x); `;
    }
    return body + 'throw new Error("no union member");';
}

function objectBody(t: RecordType | ClassType, refs: mut<TypeReference[]>, reading: boolean): string {
    let body = reading ? "const m=members(s);" : "";
    let parts: string[] = [];
    if (is<ClassType>(t)) {
        if (t.hidden) throw new Error("hidden fields");
        const ctor: borrow<ConstructorAst | null> = t.construction;
        if (ctor === null) throw new Error("no public construction");
        if (ctor.missing.len() !== 0) throw new Error("missing constructor input");
        if (reading && t.finish) throw new Error("finish obligation");
        if (reading) {
            for (const input of ctor.inputs) {
                const key = quote(input.name);
                body += `if(!m.containsKey(${key})) throw new Error("missing field");`;
                parts.push(`parse<J${refs.len()}>(m[${key}])`);
                refs.push(input.type);
            }
            body += `if(m.len()!==${parts.len()}) throw new Error("unknown field");`;
            return body + `return new T(${parts.join(",")});`;
        }
    }
    // Read record fields in layout order. Class output uses declaration order.
    if (is<ClassType>(t)) {
        for (const f of t.fields) {
            parts.push(`${quote(quote(f.name) + ":")}+stringify<J${refs.len()}>(x.${f.name})`);
            refs.push(f.type);
        }
    } else {
        for (const f of t.fields) {
            const key = quote(f.name);
            if (reading) {
                body += `if(!m.containsKey(${key})) throw new Error("missing field");`;
                parts.push(`${f.name}:parse<J${refs.len()}>(m[${key}])`);
            } else parts.push(`${quote(quote(f.name) + ":")}+stringify<J${refs.len()}>(x.${f.name})`);
            refs.push(f.type);
        }
    }
    if (reading) {
        body += `if(m.len()!==${parts.len()}) throw new Error("unknown field");`;
        return body + `return {${parts.join(",")}};`;
    }
    if (parts.len() === 0) return 'return "{}";';
    return 'return "{"+' + parts.join(' + "," + ') + '+"}";';
}

function jsonCode(t: TypeAst, reading: boolean): JsonCode {
    let refs: TypeReference[] = [];
    let body = "";
    if (is<BasicType>(t)) body = scalarBody(t.name, reading);
    else if (is<ListType>(t)) {
        refs.push(t.element);
        body = sequenceBody(t, reading);
    } else if (is<ArrayType>(t)) {
        refs.push(t.element);
        body = sequenceBody(t, reading);
    } else if (is<UnionType>(t)) {
        for (const member of t.members) refs.push(member);
        body = unionBody(t, reading);
    } else if (is<ClassType>(t)) {
        const map = ast<Map<string, int32>>();
        if (is<ClassType>(map) && t.sameDeclaration(map)) {
            const key = t.arguments[0];
            const value = t.arguments[1];
            if (key === null || value === null) throw new Error("hidden map argument");
            refs.push(key);
            refs.push(value);
            body = mapBody(reading);
        } else body = objectBody(t, refs, reading);
    } else if (is<RecordType>(t)) body = objectBody(t, refs, reading);
    else throw new Error("unknown JSON node");
    let names: string[] = [];
    for (let i: uint32 = 0; i < refs.len(); i += 1) names.push(`J${i}`);
    const head = names.len() === 0 ? "" : "<" + names.join(",") + ">";
    const text = head + (reading ? "(s)" : "(x)") + " => {" + body + "}";
    return { text: text, types: move(refs) };
}

export function stringify<T>(x: T): string {
    const write = code<(x: T) => string>(jsonCode(ast<T>(), false));
    return write(x);
}

export function parse<T>(source: string): T {
    const read = code<(s: string) => T>(jsonCode(ast<T>(), true));
    return read(token(source));
}
