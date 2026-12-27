import { Cleanup } from "@core/storage/layout";
import { identity } from "../layout/class.js";
import { TypeContents } from "@program/types/type-contents";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClassLayout } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import type { Field } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

export class PublicOwnership {
    readonly contents: TypeContents;
    private readonly finishes: Uint32Vector;
    private readonly drops: Uint32Vector;
    private readonly hidden: Uint32Vector;

    constructor(program: Program) {
        const contents = new TypeContents(program);
        let finishes = zeros(program.types.count());
        let drops = zeros(program.types.count());
        let hidden = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const layout: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(i));
            if (layout === null) continue;
            const at = layout.type.position;
            if (layout.requiresFinish) finishes.replace(at, 1);
            const cleanup = program.cleanup(layout.type);
            if (is<Cleanup>(cleanup) && cleanup.hook !== null) drops.replace(at, 1);
            for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                const field = program.field(program.at<Field>(layout.fields, j));
                if (field.restricted) hidden.replace(at, 1);
            }
        }
        contents.owned().spread(finishes);
        contents.owned().spread(drops);
        contents.owned().spread(hidden);
        this.finishes = move(finishes);
        this.drops = move(drops);
        this.hidden = move(hidden);
        this.contents = move(contents);
    }

    requiresFinish(id: TypeId): boolean { return this.finishes.at(id.position) !== 0; }
    privateState(id: TypeId): boolean { return this.hidden.at(id.position) !== 0; }

    handle(program: Program, id: TypeId): boolean {
        if (identity(program, id)) return true;
        if (!this.privateState(id) && this.drops.at(id.position) === 0) return false;
        const row = program.classLayout(id);
        return row !== null && row.form.category === null && row.form.external === null && !row.form.device;
    }
}
