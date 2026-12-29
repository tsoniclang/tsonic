// §30.4. Work can move into typed stacks only as a complete recursive ownership group.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "./class.js";
import type { Layout } from "./layout.js";
import { tagged } from "./union.js";

export class PendingGroups {
    private heads: Uint32Vector;
    private start: Uint32Vector;
    private next: Uint32Vector;

    constructor(program: Program, layout: Layout, used: Uint32Vector) {
        const count = program.types.count();
        this.heads = zeros(count);
        this.start = zeros(count);
        this.next = zeros(count);
        let blocked = zeros(count);
        let inline = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (used.at(i) === 0) {
                continue;
            }
            const type = new Id<TypeRow>(i);
            const group = layout.releasing.group(type);
            if (group !== null) {
                if (
                    !ownStruct(program, type) ||
                    layout.reads(type) ||
                    layout.changes(type) ||
                    layout.releasing.throws(type) ||
                    layout.steps.at(type) === null ||
                    !layout.demand.release(type)
                ) {
                    blocked.replace(group, 1);
                }
                if (tagged(program, type) && layout.boxes.has(type)) {
                    inline.replace(group, 1);
                }
            }
            if (layout.steps.at(type) === null) {
                continue;
            }
            for (let cursor = layout.contents.first(type); cursor !== 0; cursor = layout.contents.next(cursor)) {
                const edge = layout.contents.edge(cursor);
                if (!edge.owned || !layout.releasing.requiresPlan(edge.type)) {
                    continue;
                }
                const child = layout.releasing.group(edge.type);
                if (group !== null && child !== null && group === child) {
                    continue;
                }
                if (child !== null) {
                    blocked.replace(child, 1);
                }
                if (group !== null) {
                    blocked.replace(group, 1);
                }
            }
        }
        for (let i = count; i > 0; i -= 1) {
            if (used.at(i - 1) === 0) {
                continue;
            }
            const group = layout.releasing.group(new Id<TypeRow>(i - 1));
            if (group === null || blocked.at(group) !== 0 || inline.at(group) === 0) {
                continue;
            }
            this.start.replace(i - 1, group + 1);
            this.next.replace(i - 1, this.heads.at(group));
            this.heads.replace(group, i);
        }
    }

    has(type: TypeId): boolean {
        return this.start.at(type.position) !== 0;
    }

    members(type: TypeId): IdList<TypeRow> {
        let list = new IdList<TypeRow>();
        const group = this.start.at(type.position);
        for (let i = this.heads.at(group - 1); i !== 0; i = this.next.at(i - 1)) {
            list.append(new Id<TypeRow>(i - 1));
        }
        return move(list);
    }
}
