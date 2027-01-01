import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";
import { Form, nativePath, onType, scalar } from "./signatures";

export function implementsTrait(doc: Document, owner: uint32, trait: string): string {
    const j: borrow<Json> = doc.json;
    for (const id of j.children(j.get(doc.inner(owner), "impls"))) {
        const impl = doc.inner(doc.item(j.text(id)));
        if (!onType(doc, impl, owner) || nativePath(doc, j.get(impl, "trait")) !== trait) {
            continue;
        }
        if (j.field(impl, "is_negative") === "true") {
            return "no";
        }
        const generics = j.get(impl, "generics");
        if (j.first(j.get(generics, "where_predicates")) !== 0) {
            return "if";
        }
        for (const param of j.children(j.get(generics, "params"))) {
            if (j.first(j.get(j.first(j.get(param, "kind")), "bounds")) !== 0) {
                return "if";
            }
        }
        return "yes";
    }
    return "no";
}

// A Copy handle may still hide a loan. Inspect every declared field,
// including those outside the requested set of member names.
export function plainRecord(doc: Document, homes: Homes, inner: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const record = j.get(j.get(inner, "kind"), "plain");
    if (j.field(record, "has_stripped_fields") !== "false") {
        return false;
    }
    if (j.first(j.get(j.get(inner, "generics"), "params")) !== 0) {
        return false;
    }
    for (const id of j.children(j.get(record, "fields"))) {
        const row = doc.item(j.text(id));
        if (j.field(row, "visibility") !== "public" || !plainField(doc, homes, doc.inner(row))) {
            return false;
        }
    }
    return true;
}

export function plainField(doc: Document, homes: Homes, type: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const row = j.first(type);
    const kind = j.key(row);
    if (kind === "raw_pointer") {
        return true;
    }
    if (kind === "primitive" || kind === "resolved_path") {
        const primitive = kind === "primitive" ? j.text(row) : doc.primitive(j.field(row, "id"), homes.aliases);
        if (primitive === "usize" || primitive === "isize") {
            return true;
        }
    }
    if (kind === "array") {
        return parseUint32(j.field(row, "len")) !== null && plainField(doc, homes, j.get(row, "type"));
    }
    return addressable(doc, homes, type);
}

export function platformInteger(name: string): boolean {
    return name === "usize" || name === "isize";
}

export function addressable(doc: Document, homes: Homes, type: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const row = j.first(type);
    if (j.key(row) === "primitive") {
        return platformInteger(j.text(row)) || !scalar(j.text(row)).isEmpty();
    }
    if (j.key(row) !== "resolved_path") {
        return false;
    }
    const name = nativePath(doc, row);
    if (name === "core::ffi::c_void" || name === "core::ffi::primitives::c_char") {
        return true;
    }
    const id = j.field(row, "id");
    const alias = doc.primitive(id, homes.aliases);
    if (!alias.isEmpty()) {
        return platformInteger(alias) || !scalar(alias).isEmpty();
    }
    const inner = doc.inner(doc.item(id));
    return (
        j.key(inner) === "struct" &&
        implementsTrait(doc, doc.item(id), "core::marker::Copy") === "yes" &&
        plainRecord(doc, homes, inner)
    );
}

export function addressForm(value: owned<Form>, write: boolean, required: boolean, output: boolean): Form {
    value.copy = true;
    value.pointer = true;
    value.text = "Pointer<" + value.text + ">";
    if (output) {
        value.text = "mut<" + value.text + " | null>";
        value.conversion = "raw-output";
    } else if (!required) {
        value.text += " | null";
        value.conversion = write ? "raw-result" : "raw-constant";
    } else {
        value.conversion = write ? "raw-address" : "raw-const";
    }
    return move(value);
}

export class AddressChoice {
    readonly suffix: string;
    inputs: Map<uint32, string>;

    constructor(suffix: owned<string>) {
        this.suffix = suffix;
        this.inputs = new Map<uint32, string>();
    }

    withInput(row: uint32, position: uint32, kind: string): AddressChoice {
        let next = new AddressChoice(this.suffix + "#" + kind + "." + `${position}`);
        for (const item of this.inputs) {
            next.inputs.set(item.key, item.value);
        }
        next.inputs.set(row, kind);
        return move(next);
    }
}
