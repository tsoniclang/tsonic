import { Document } from "./packages/document";
import { Signature } from "./packages/signatures";
import { project } from "./forms";
import { contracts } from "./interfaces";

export function iteration(doc: Document, type: uint32): string {
    let advance = false;
    let current = "";
    let disposable = false;
    for (const name of contracts(doc, type)) { if (name === "System.IDisposable") { disposable = true; } }
    const end = doc.limit(2, type, 5, 6);
    for (let method = doc.get(2, type, 5); method < end; method += 1) {
        if ((doc.get(6, method, 2) & 23) !== 6) { continue; }
        const name = doc.text(6, method, 3);
        if (name !== "MoveNext" && name !== "get_Current" && name !== "Dispose") { continue; }
        const sig = new Signature(doc, method);
        if (sig.inputs.count !== 0) { continue; }
        if (name === "MoveNext" && sig.result.name === "System.Boolean") { advance = true; }
        if (name === "get_Current") { current = project(sig.result, true, 3).text; }
        if (name === "Dispose" && sig.result.name === "System.Void") { disposable = true; }
    }
    if (!advance || current.isEmpty || !disposable) { throw new Error("Missing iteration or disposal contract"); }
    return "Sequence<" + current + ">";
}
