import {
    ArrayType,
    BasicType,
    ClassType,
    ConstructorAst,
    type FunctionAst,
    ListType,
    RecordType,
    type TypeAst,
    TypeReference,
    UnionType,
} from "common:ast";
import { Map, Set } from "common:collections";
import { join, parseFloat32, parseFloat64 } from "common:text";
import { ast } from "lang:ast";
import { code } from "lang:comptime";

import { quote } from "./path";
import { Document, Place, nullKind, booleanKind, numberKind, stringKind, objectKind, arrayKind } from "./reader";
import { Writer } from "./writer";

type Program = { text: string; types: TypeReference[] };

// The generated arrows see their enclosing T and each immediate child type.
// Neither program text nor type names are derived from the JSON document.
function child(refs: mut<TypeReference[]>, type: TypeReference): string {
    const name = `J${refs.len()}`;
    refs.push(type);
    return name;
}

function nullable(t: TypeAst): boolean {
    if (is<BasicType>(t)) {
        return t.name === "null";
    }
    return is<UnionType>(t) && t.absent;
}

function stringKey(t: TypeAst): boolean {
    return is<BasicType>(t) && t.name === "string";
}

function kind(name: string, mode: string): string {
    const tag =
        name === "string"
            ? stringKind
            : name === "boolean"
              ? booleanKind
              : name === "null"
                ? nullKind
                : name === "object"
                  ? objectKind
                  : name === "array"
                    ? arrayKind
                    : numberKind;
    if (mode === "match") {
        return `if(d.kind(i)!==${tag}) return 0;`;
    }
    if (name === "array" || name === "object") {
        return `const i=d.enter(cursor,${tag},${quote(name)});`;
    }
    return `d.require(i,${tag},${quote(name)});`;
}

// The spelling of a literal or an integer is already JSON.
function simple(name: string, value: string): string {
    if (name === "null") {
        return '"null"';
    }
    if (name === "boolean") {
        return value + '?"true":"false"';
    }
    if (
        name === "int8" ||
        name === "uint8" ||
        name === "int16" ||
        name === "uint16" ||
        name === "int32" ||
        name === "uint32" ||
        name === "int64" ||
        name === "uint64"
    ) {
        return "`${" + value + "}`";
    }
    return "";
}

// All bounds are decimal prefixes. A signed accumulator stays negative for
// a negative spelling so the most negative value never has to be negated.
function cutoff(name: string): string {
    if (name === "uint8") {
        return "25";
    }
    if (name === "uint16") {
        return "6553";
    }
    if (name === "uint32") {
        return "429496729";
    }
    if (name === "uint64") {
        return "1844674407370955161";
    }
    if (name === "int8") {
        return "12";
    }
    if (name === "int16") {
        return "3276";
    }
    if (name === "int32") {
        return "214748364";
    }
    return "922337203685477580";
}

function integer(name: string, mode: string): string {
    const signed = name === "int8" || name === "int16" || name === "int32" || name === "int64";
    const limit = cutoff(name);
    const reject = mode === "match" ? "return 0;" : `throw d.error(i,"expected ${name}");`;
    let body = "let at=i.at;let c=d.code(at);const minus=c===45;if(minus){at=d.advance(at);c=d.code(at);}";
    if (!signed) {
        body += "if(minus&&c!==48){" + reject + "}";
    }
    body += `let value:${name}=0;while(true){`;
    body += "if(c<48||c>57){if(c===46||c===69||c===101){" + reject + "}break;}";
    body += `const x=${name}(c-48);`;
    if (signed) {
        body += `if(minus){if(value<-${limit}||(value===-${limit}&&x>8)){${reject}}value=value*10-x;}else{`;
    }
    const last = signed ? "7" : "5";
    body += `if(value>${limit}||(value===${limit}&&x>${last})){${reject}}value=value*10+x;`;
    if (signed) {
        body += "}";
    }
    return body + "at=d.advance(at);c=d.code(at);}" + (mode === "match" ? "return 2;" : "i.at=at;return value;");
}

function scalar(name: string, mode: string): string {
    const word = name === "string" || name === "boolean" || name === "null";
    if (name === "string" && mode === "write") {
        return "w.quoted(x);";
    }
    const text = simple(name, "x");
    if (text === "" && name !== "string" && name !== "float32" && name !== "float64") {
        throw new Error("The compiler supplied an unknown BasicType name for JSON: " + name);
    }
    if (mode === "write") {
        return text === "" ? "w.number(`${x}`);" : "w.put(" + text + ");";
    }
    const test = kind(word ? name : "number", mode);
    if (word) {
        if (mode === "match") {
            return test + "return 2;";
        }
        if (name === "null") {
            return test + "if(d.present(i))i.at=d.endOfWord(i.at);return null;";
        }
        if (name === "string") {
            return test + "return d.text(i);";
        }
        return test + "const b=d.code(i.at)===116;i.at=d.endOfWord(i.at);return b;";
    }
    if (name !== "float32" && name !== "float64") {
        return test + integer(name, mode);
    }
    const parse = name === "float32" ? "parseFloat32" : "parseFloat64";
    const number = test + `const end=d.endOfWord(i.at);const n=${parse}(d.spelling(i,end));`;
    if (mode === "match") {
        return number + "return n===null?0:2;";
    }
    return number + `if(n===null)throw d.error(i,"expected ${name}");i.at=end;return n;`;
}

// A match can only get worse as each child is examined.
function matchChild(type: string, position: string): string {
    return `const r${type}=rank<${type}>(d,${position});if(r${type}===0)return 0;if(r${type}===1)matched=1;`;
}

function sequence(t: ListType | ArrayType, mode: string, refs: mut<TypeReference[]>): string {
    const element = child(refs, t.element);
    if (mode === "write") {
        return (
            'w.begin("[");let k:uint32=0;for(const v of x){w.element(k);emit<' +
            element +
            '>(w,v);k+=1;}w.end("]",k===0);'
        );
    }
    let body = kind("array", mode);
    if (is<ArrayType>(t)) {
        body += `if(d.size(i)!==${t.length})` + (mode === "match" ? "return 0;" : 'throw d.error(i,"array length");');
    }
    body += "let p=d.first(i);";
    if (mode === "match") {
        return body + "let matched=2;while(d.more(p)){" + matchChild(element, "p") + "p=d.next(p);}return matched;";
    }
    if (is<ListType>(t)) {
        return (
            body + `let a:${element}[]=[];while(d.more(p)){a.push(decode<${element}>(d,p));d.after(p);}return move(a);`
        );
    }
    let values: string[] = [];
    for (let k: uint32 = 0; k < t.length; k += 1) {
        if (k !== 0) {
            body += "d.after(p);";
        }
        body += `const v${k}=decode<${element}>(d,p);`;
        values.push(`move(v${k})`);
    }
    return body + "return [" + values.join(",") + "];";
}

function dictionary(t: ClassType, mode: string, refs: mut<TypeReference[]>): string {
    const key = t.arguments[0];
    const value = t.arguments[1];
    if (key === null || value === null) {
        throw new Error("JSON requires visible map key and value types");
    }
    const keyed = stringKey(ast(key));
    const k = child(refs, key);
    const v = child(refs, value);
    if (mode === "write") {
        if (keyed) {
            return `w.begin("{");let first=true;for(const e of x){w.key(e.key,first);emit<${v}>(w,e.value);first=false;}w.end("}",first);`;
        }
        return `w.begin("[");let n:uint32=0;for(const e of x){w.element(n);w.begin("[");w.element(0);emit<${k}>(w,e.key);w.element(1);emit<${v}>(w,e.value);w.end("]",false);n+=1;}w.end("]",n===0);`;
    }
    let body = kind(keyed ? "object" : "array", mode);
    if (mode === "read") {
        body += `let m=new Map<${k},${v}>();`;
    } else {
        body += "let matched=2;";
        if (!keyed) {
            body += `let seen=new Set<${k}>();`;
        }
    }
    body += "let p=d.first(i);while(d.more(p)){";
    if (keyed) {
        body +=
            mode === "match"
                ? "p=d.member(p);" + matchChild(v, "p")
                : `const name=d.text(p);p=d.colon(p);m.set(name,decode<${v}>(d,p));`;
    } else {
        const bad = mode === "match" ? "return 0;" : 'throw d.error(p,"expected key and value");';
        body += `if(d.kind(p)!==${arrayKind}||d.size(p)!==2)${bad}let key=d.first(p);`;
        if (mode === "match") {
            body +=
                "const val=d.next(key);" +
                matchChild(k, "key") +
                matchChild(v, "val") +
                `const a=decode<${k}>(d,key);if(!seen.insert(a))return 0;`;
        } else {
            body += `let a=decode<${k}>(d,key);if(m.containsKey(a))throw d.error(d.first(p),"duplicate map key");d.after(key);m.set(move(a),decode<${v}>(d,key));`;
        }
    }
    body += keyed && mode === "read" ? "d.after(p);}" : "p=d.next(p);}";
    return body + (mode === "match" ? "return matched;" : "return move(m);");
}

function object(t: RecordType | ClassType, mode: string, refs: mut<TypeReference[]>): string {
    if (is<ClassType>(t) && t.hidden) {
        throw new Error("JSON cannot expose hidden fields");
    }
    let body = mode === "write" ? "" : kind("object", mode);
    if (mode === "match") {
        body += "let matched=2;let known:uint32=0;";
    }
    let args: string[] = [];
    if (mode !== "write") {
        body += "let next=d.first(i);";
    }
    if (is<ClassType>(t) && mode === "read") {
        if (t.finish) {
            throw new Error("JSON cannot take a finish obligation");
        }
        const ctor: borrow<ConstructorAst | null> = t.construction;
        if (ctor === null || ctor.missing.len() !== 0) {
            throw new Error("JSON needs complete public construction");
        }
        for (const input of ctor.inputs) {
            const a = child(refs, input.type);
            const value = "v" + a;
            const get = nullable(ast(input.type)) ? "find" : "required";
            const key = quote(input.name);
            body += `d.${get}(i,${key},${quote(key + ":")},next);let ${value}=decode<${a}>(d,next);`;
            if (refs.len() < ctor.inputs.len()) {
                body += `if(d.present(next))d.after(next);`;
            }
            const arg = input.owned ? "move(" + value + ")" : value;
            args.push((input.rest ? "..." : "") + arg);
        }
        return body + "try{return new T(" + args.join(",") + ");}catch(e){throw d.error(i,e.message);}";
    }
    for (const f of t.fields) {
        const a = child(refs, f.type);
        const key = quote(f.name);
        if (mode === "write") {
            const first = refs.len() === 1 ? "true" : "false";
            const compact = quote((refs.len() === 1 ? "{" : ",") + key + ":");
            const indented = quote(key + ": ");
            body += `w.label(${compact},${indented},${first});emit<${a}>(w,x.${f.name});`;
        } else if (mode === "match") {
            body += `d.find(i,${key},${quote(key + ":")},next);if(d.present(next))known+=1;` + matchChild(a, "next");
        } else {
            const get = nullable(ast(f.type)) ? "find" : "required";
            body += `d.${get}(i,${key},${quote(key + ":")},next);`;
            body += `let v${a}=decode<${a}>(d,next);`;
            args.push(`${f.name}:move(v${a})`);
        }
        if (mode !== "write" && refs.len() < t.fields.len()) {
            body += mode === "read" ? "if(d.present(next))d.after(next);" : "if(d.present(next))next=d.next(next);";
        }
    }
    if (mode === "write") {
        return refs.len() === 0 ? 'w.begin("{");w.end("}",true);' : body + 'w.end("}",false);';
    }
    if (mode === "match") {
        return body + "return known===d.size(i)?matched:1;";
    }
    return body + "return {" + args.join(",") + "};";
}

// A full match outranks a match that ignored one or more names. Ties fail.
// No constructor runs until exactly one member has been selected.
function union(t: UnionType, mode: string, refs: mut<TypeReference[]>): string {
    let body = "";
    if (t.absent) {
        if (mode === "write") {
            body = 'if(x===null){w.put("null");return;}';
        } else {
            body =
                `if(d.kind(i)===${nullKind})` +
                (mode === "match" ? "return 2;" : "{if(d.present(i))i.at=d.endOfWord(i.at);return null;}");
        }
    }
    if (t.members.len() === 1 && mode !== "write") {
        const a = child(refs, t.members[0]);
        return body + (mode === "match" ? `return rank<${a}>(d,i);` : `return decode<${a}>(d,i);`);
    }
    if (mode !== "write") {
        body += "let best=0;let winner=0;let tie=false;";
    }
    let calls: string[] = [];
    for (const item of t.members) {
        const a = child(refs, item);
        const slot = refs.len();
        const last = slot === t.members.len();
        if (mode === "write") {
            if (last) {
                body += `emit<${a}>(w,x);`;
            } else {
                body += `if(is<${a}>(x)){emit<${a}>(w,x);return;}`;
            }
        } else {
            body += `const r${slot}=rank<${a}>(d,i);if(r${slot}>best){best=r${slot};winner=${slot};tie=false;}else if(r${slot}===best)tie=true;`;
            if (!last) {
                calls.push(`if(winner===${slot})`);
            }
            calls.push(`return decode<${a}>(d,i);`);
        }
    }
    if (mode === "write") {
        return body;
    }
    if (mode === "match") {
        return body + "return tie?0:best;";
    }
    return (
        body +
        'if(best===0)throw d.error(i,"no union member");if(tie)throw d.error(i,"ambiguous union");' +
        calls.join("")
    );
}

function generate(t: TypeAst, mode: string): Program {
    let refs: TypeReference[] = [];
    let body = "";
    if (is<BasicType>(t)) {
        body = scalar(t.name, mode);
    } else if (is<ArrayType>(t)) {
        body = sequence(t, mode, refs);
    } else if (is<ListType>(t)) {
        body = sequence(t, mode, refs);
    } else if (is<UnionType>(t)) {
        body = union(t, mode, refs);
    } else if (is<ClassType>(t)) {
        const sample = ast<Map<string, int32>>();
        body = is<ClassType>(sample) && t.sameDeclaration(sample) ? dictionary(t, mode, refs) : object(t, mode, refs);
    } else if (is<RecordType>(t)) {
        body = object(t, mode, refs);
    } else {
        throw new Error("The compiler supplied the reserved LaterType or an unknown TypeAst to JSON");
    }
    let names: string[] = [];
    for (let i: uint32 = 0; i < refs.len(); i += 1) {
        names.push(`J${i}`);
    }
    const head = names.len() === 0 ? "" : "<" + names.join(",") + ">";
    const container = is<ListType | ArrayType | ClassType | RecordType>(t);
    const inputs = mode === "write" ? "(w,x)" : mode === "read" && container ? "(d,cursor)" : "(d,i)";
    return { text: head + inputs + "=>{" + body + "}", types: move(refs) };
}

function rank<T>(d: Document, i: Place): int32 {
    const f = code<(d: Document, i: Place) => int32>(generate(ast<T>(), "match"));
    return f(d, i);
}
export function decode<T>(d: Document, i: mut<Place>): origins<T, d> {
    const f = code<(d: Document, i: mut<Place>) => origins<T, d>>(generate(ast<T>(), "read"));
    return f(d, i);
}
export function emit<T>(w: mut<Writer>, x: T): void {
    const f = code<(w: mut<Writer>, x: T) => void>(generate(ast<T>(), "write"));
    f(w, x);
}
