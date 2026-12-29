import { Document } from "./document";
import { assembly } from "./identity";
export function forwards(doc: Document): Map<string, string> {
    let result = new Map<string, string>();
    for (let row: uint32 = 1; row <= doc.count(39); row += 1) {
        const flags = doc.get(39, row, 0);
        const target = doc.get(39, row, 4);
        if ((flags & 2097152) === 0 || (target & 3) !== 1) {
            continue;
        }
        const name = doc.text(39, row, 3) + "." + doc.text(39, row, 2);
        result.set(name, assembly(doc, target >> 2));
    }
    return move(result);
}
