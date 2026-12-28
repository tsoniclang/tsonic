import { Document } from "./document";
import { Home } from "./homes";
import { Item, Library } from "./links";
import { scalar } from "./signatures";

// Safe inherent functions returning Self. Checked against expanded std and
// fully qualified function item types in test/libraries/standard.test.mjs.
const release = "1.98.1";
const canonical = "core::io::error::Error";
const exposed = "std::io::Error";

export function ioError(lib: Library, doc: Document, owner: Home): boolean {
    const crate = lib.crate;
    return crate !== null && crate.name === "core" && lib.instance.startsWith("core#") &&
        doc.canonical(doc.json.field(owner.item, "id")) === canonical;
}

export function standardMembers(lib: mut<Library>, doc: Document, owner: Home, type: string, seen: Set<string>): void {
    const crate = lib.crate;
    if (crate === null || crate.version !== release || !ioError(lib, doc, owner)) return;
    const target = doc.json.field(doc.json.get(doc.json.root, "target"), "triple");
    if (target !== "x86_64-unknown-linux-gnu" && target !== "aarch64-apple-darwin") return;
    for (const signature of ["last_os_error()", "from_raw_os_error(i32)"]) {
        const parts = signature.split("(");
        const name = parts[0];
        if (seen.has(name)) {
            lib.code = "RUST_VERSION";
            lib.error = "Rustdoc supplies " + canonical + "::" + name + ". Review and remove the supplemental declaration.";
            return;
        }
        let method = new Item(lib.instance, name, owner.path + "::" + name, lib.instance + "::" + owner.path);
        method.link.path = exposed + "::" + name;
        method.link.result = type;
        let inputs: string[] = [];
        if (parts[1] !== ")") {
            const argument = scalar(parts[1].split(")")[0]);
            method.link.inputs.add(argument);
            method.link.names.add("code");
            method.link.conversions.add("direct");
            inputs.add("code: " + argument);
        }
        method.link.conversions.add("direct");
        method.operation(false);
        method.text = "static " + name + "(" + inputs.join(", ") + "): " + type + ";";
        lib.add(move(method));
    }
}
