import { Document } from "./document";
import { Json } from "./json";

export function argumentsOf(j: Json, path: uint32): uint32[] {
    let result: uint32[] = [];
    const list = j.get(j.get(path, "args"), "angle_bracketed");
    for (const arg of j.children(j.get(list, "args"))) {
        const type = j.get(arg, "type");
        if (type !== 0 || j.get(arg, "lifetime") === 0) { result.add(type); }
    }
    return move(result);
}

export function associated(j: Json, path: uint32, name: string): uint32 {
    const list = j.get(j.get(path, "args"), "angle_bracketed");
    for (const row of j.children(j.get(list, "constraints"))) {
        if (j.field(row, "name") === name) {
            return j.get(j.get(j.get(row, "binding"), "equality"), "type");
        }
    }
    return 0;
}

export function nativePath(doc: Document, path: uint32): string {
    const id = doc.json.field(path, "id");
    const name = doc.canonical(id);
    return name.isEmpty ? doc.json.field(path, "path") : name;
}

export function parameter(j: Json, pair: uint32): uint32 { return j.next(pair, j.first(pair)); }

export function nameOf(j: Json, pair: uint32, position: uint32): string {
    const name = j.text(j.first(pair));
    if (name === "self") { return "this"; }
    if (name.isEmpty || name === "_" || name.split(" ").count > 1 || name.split("(").count > 1) {
        return `arg${position}`;
    }
    return spelling(name);
}

export function spelling(name: string): string {
    const keywords = " abstract as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of package private protected public return static super switch this throw true try type typeof var void while with yield ";
    return keywords.split(" " + name + " ").count > 1 ? name + "_" : name;
}

export function scalar(name: string): string {
    if (name === "bool") { return "boolean"; }
    if (name === "f32") { return "float32"; }
    if (name === "f64") { return "float64"; }
    if (name === "i8") { return "int8"; }
    if (name === "i16") { return "int16"; }
    if (name === "i32") { return "int32"; }
    if (name === "i64") { return "int64"; }
    if (name === "u8") { return "uint8"; }
    if (name === "u16") { return "uint16"; }
    if (name === "u32") { return "uint32"; }
    if (name === "u64") { return "uint64"; }
    return "";
}

export function runtime(name: string): string {
    if (name === "tsonic_runtime::F16") { return "float16"; }
    if (name === "tsonic_runtime::BF16") { return "bfloat16"; }
    if (name === "tsonic_runtime::Text") { return "string"; }
    if (name === "tsonic_runtime::Position") { return "Position"; }
    if (name === "tsonic_runtime::Failure") { return "Error"; }
    if (name === "tsonic_runtime::Unknown") { return "Unknown"; }
    return "";
}
