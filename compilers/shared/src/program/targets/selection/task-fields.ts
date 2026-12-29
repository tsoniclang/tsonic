import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { Cleanup, type Field } from "../../../core/storage/layout.js";
import { is, move, type uint32 } from "../../../platform/core.js";
import { kindTask } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { FieldPart } from "../../types/type-contents.js";
import type { Facts } from "./facts.js";

// One propagation from the mandatory task fields through structural owners.
// A collection, an optional arm or a hook is not evidence of a certain loss.
export class TaskFields {
    private readonly fields: Uint32Vector;

    constructor(program: Program, selected: Facts) {
        const count = program.types.count();
        let fields = zeros(count);
        let parents = new Graph(count);
        let pending = new Uint32Vector(count);
        for (let owner: uint32 = 0; owner < count; owner += 1) {
            const type = new Id<TypeRow>(owner);
            if (!selected.index.release(type)) {
                continue;
            }
            const cleanup = program.cleanup(type);
            if (!is<Cleanup>(cleanup) || cleanup.hook !== null) {
                continue;
            }
            for (let cursor = selected.contents.first(type); cursor !== 0; cursor = selected.contents.next(cursor)) {
                const part = selected.contents.edge(cursor);
                const path = part.path;
                if (!part.owned || !is<FieldPart>(path)) {
                    continue;
                }
                if (!program.types.kind(part.type).same(kindTask)) {
                    parents.connect(part.type.position, owner);
                    continue;
                }
                const members = program.fieldsOf(type);
                if (members !== null) {
                    fields.replace(owner, program.at(members, path.position).position + 1);
                    pending.append(owner);
                }
                break;
            }
        }
        while (pending.count() !== 0) {
            const inner = pending.pop();
            const field = fields.at(inner);
            for (let edge = parents.first(inner); edge !== 0; edge = parents.next(edge)) {
                const outer = parents.target(edge);
                if (fields.at(outer) === 0) {
                    fields.replace(outer, field);
                    pending.append(outer);
                }
            }
        }
        this.fields = move(fields);
    }

    field(type: TypeId): Id<Field> | null {
        const id = this.fields.at(type.position);
        return id === 0 ? null : new Id<Field>(id - 1);
    }
}
