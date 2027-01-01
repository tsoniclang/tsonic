import { implementsTrait } from "./addresses";
import { Document } from "./document";
import { Home } from "./homes";
import { Json } from "./json";
import { Fact, Item, Library, standardInstance } from "./links";
import { scalar } from "./signatures";

// Safe inherent functions returning Self. Checked against expanded std and
// fully qualified function item types in test/reader/standard.test.mjs.
const release = "1.98.1";
const canonical = "core::io::error::Error";
const exposed = "std::io::Error";

export function ioError(lib: Library, doc: Document, owner: Home): boolean {
    const crate = lib.crate;
    return (
        crate !== null &&
        crate.name === "core" &&
        standardInstance(lib.instance, "core") &&
        doc.canonical(doc.json.field(owner.item, "id")) === canonical
    );
}

// The blanket implementation is in alloc, outside the receiver's document.
function display(lib: mut<Library>, doc: Document, owner: Home, type: string): void {
    const j: borrow<Json> = doc.json;
    if (j.first(j.get(j.get(doc.inner(owner.item), "generics"), "params")) !== 0) {
        return;
    }
    if (implementsTrait(doc, owner.item, "core::fmt::Display") !== "yes") {
        return;
    }
    let method = new Item(lib.instance, "to_string", owner.path + "::to_string", lib.instance + "::" + owner.path);
    method.link.path = "<" + owner.path + " as std::string::ToString>::to_string";
    method.link.result = "string";
    method.link.receiver = true;
    method.link.inputs.push(type);
    method.link.names.push("this");
    method.link.conversions.push("&");
    method.link.conversions.push("direct");
    method.operation(false);
    method.facts.push(new Fact("receiver", 0, "escapes", "no", ""));
    method.text = "to_string(): string;";
    lib.add(move(method));
}

export function standardMembers(lib: mut<Library>, doc: Document, owner: Home, type: string, seen: Set<string>): void {
    if (!seen.contains("to_string")) {
        display(lib, doc, owner, type);
    }
    const crate = lib.crate;
    if (crate === null || crate.version !== release || !ioError(lib, doc, owner)) {
        return;
    }
    const target = doc.json.field(doc.json.get(doc.json.root, "target"), "triple");
    if (target !== "x86_64-unknown-linux-gnu" && target !== "aarch64-apple-darwin") {
        return;
    }
    for (const signature of ["last_os_error()", "from_raw_os_error(i32)"]) {
        const parts = signature.split("(");
        const name: borrow<string> = parts[0];
        if (seen.contains(name)) {
            lib.code = "RUST_VERSION";
            lib.error =
                "Rustdoc supplies " + canonical + "::" + name + ". Review and remove the supplemental declaration.";
            return;
        }
        let method = new Item(lib.instance, name, owner.path + "::" + name, lib.instance + "::" + owner.path);
        method.link.path = exposed + "::" + name;
        method.link.result = type;
        let inputs: string[] = [];
        if (parts[1] !== ")") {
            const argument = scalar(parts[1].split(")")[0]);
            method.link.inputs.push(argument);
            method.link.names.push("code");
            method.link.conversions.push("direct");
            inputs.push("code: " + argument);
        }
        method.link.conversions.push("direct");
        method.operation(false);
        method.text = "static " + name + "(" + inputs.join(", ") + "): " + type + ";";
        lib.add(move(method));
    }
}
