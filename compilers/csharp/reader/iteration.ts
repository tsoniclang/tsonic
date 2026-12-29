import { Document } from "./packages/document";
import { Spellings } from "./packages/identity";
import { Assembly } from "./packages/assemblies";
import { Signature } from "./packages/signatures";
import { project } from "./forms";
import { noCondition } from "./guarantees";

export function iteration(source: Assembly, type: uint32, names: Spellings): string {
    const doc: borrow<Document> = source.doc;
    const owner = source.members.publicName(doc, type);
    let advance = false;
    let current = "";
    let disposable = false;
    const end = doc.limit(2, type, 5, 6);
    for (let method = doc.get(2, type, 5); method < end; method += 1) {
        const flags = doc.get(6, method, 2);
        if ((flags & 16) !== 0) {
            continue;
        }
        const name = doc.text(6, method, 3);
        const explicit = name === "System.IDisposable.Dispose";
        if (!explicit && ((flags & 7) !== 6 || (name !== "MoveNext" && name !== "get_Current" && name !== "Dispose"))) {
            continue;
        }
        const sig = new Signature(doc, method);
        if (sig.inputs.len() !== 0 || sig.generic !== 0) {
            continue;
        }
        if (!noCondition(source, owner, method * 32, sig.result, sig.inputs)) {
            throw new Error("Implicit step " + owner + "." + name + " needs a memory safety condition");
        }
        if (name === "MoveNext" && sig.result.name === "System.Boolean") {
            advance = true;
        }
        if (name === "get_Current") {
            current = project(sig.result, true, 3, names).text;
        }
        if ((name === "Dispose" || explicit) && sig.result.name === "System.Void") {
            disposable = true;
        }
    }
    if (!advance || current.isEmpty() || !disposable) {
        throw new Error("Missing iteration or disposal contract");
    }
    return "Sequence<" + current + ">";
}
