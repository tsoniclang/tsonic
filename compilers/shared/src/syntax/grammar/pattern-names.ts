import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { is, move, type uint32 } from "../../platform/core.js";
import type { ParsedFile } from "../events/file.js";
import { GapPart, Part, PartName, Parts, RestPart } from "../nodes/parts.js";
import { Identifier } from "../nodes/production.js";

// The new names of a pattern by their positions in the file, in the order of the source. A default can have names of its own,
// which stay inside of it.
export function patternNames(file: ParsedFile, root: uint32): Uint32Vector {
    const end = root + file.rows.width(root);
    let names = new Uint32Vector(file.rows.width(root));
    let position = root;
    while (position < end) {
        const data = file.rows.production(position);
        if (is<PartName>(data)) {
            names.append(position);
        }
        const part =
            is<Parts>(data) ||
            is<Part>(data) ||
            is<RestPart>(data) ||
            is<GapPart>(data) ||
            is<PartName>(data) ||
            is<Identifier>(data);
        const step: uint32 = part ? 1 : file.rows.width(position);
        position += step;
    }
    return move(names);
}
