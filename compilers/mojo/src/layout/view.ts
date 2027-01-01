import { Id } from "@base/identity/id";
import type { Selection } from "@program/targets/publication/select";
import type { Dispatch } from "@program/targets/selection/dispatch";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindSlice } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

export const releaseName = "release";

// The interface types.
export class Views {
    // By type: one if a slice is seen through this interface. Then the loans of the type have a count beside the object.
    private readArms: Uint32Vector;
    private starts: Uint32Vector;
    private subjects: Uint32Vector;
    private counted: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        this.readArms = zeros(program.types.count());
        this.starts = zeros(program.types.count());
        this.counted = zeros(program.types.count());
        const dispatch: borrow<Dispatch> = selection.facts.dispatch;
        for (let position: uint32 = 0; position < dispatch.deliveryCount(); position += 1) {
            const id = dispatch.deliveryId(position);
            const delivery = program.delivery(id);
            const type = dispatch.deliveryType(position);
            if (program.types.kind(delivery.concrete).same(kindSlice)) {
                this.counted.replace(type.position, 1);
            }
            const previous = this.readArms.at(type.position);
            if (previous === 0xffff_ffff) {
                continue;
            }
            let reads = !selection.facts.index.ownsDelivery(id) && !selection.facts.outside.gives(type);
            for (let i: uint32 = 0; reads && i < delivery.functions.count; i += 1) {
                const method = program.at(delivery.functions, i);
                const signature = program.instance(method).signature;
                reads = program.input(program.at(signature.inputs, 0)).content.read();
            }
            this.readArms.replace(type.position, reads ? previous + 1 : 0xffff_ffff);
        }
        let total: uint32 = 0;
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            this.starts.replace(i, total);
            const count = this.readArms.at(i);
            if (count === 0xffff_ffff) {
                this.readArms.replace(i, 0);
            } else {
                total += count;
            }
        }
        this.subjects = zeros(total);
        let used = zeros(program.types.count());
        for (let i: uint32 = 0; i < dispatch.deliveryCount(); i += 1) {
            const type = dispatch.deliveryType(i);
            if (this.readArms.at(type.position) !== 0) {
                const subject = program.delivery(dispatch.deliveryId(i)).concrete;
                const at = used.at(type.position);
                this.subjects.replace(this.starts.at(type.position) + at, subject.position);
                used.replace(type.position, at + 1);
            }
        }
    }

    receivers(type: TypeId): uint32 {
        return this.readArms.at(type.position);
    }

    subject(type: TypeId, position: uint32): TypeId {
        return new Id<TypeRow>(this.subjects.at(this.starts.at(type.position) + position));
    }

    counts(type: TypeId): boolean {
        return this.counted.at(type.position) !== 0;
    }
}
