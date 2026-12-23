import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { TextIndex } from "../base/text-index.js";
import { Region, type RegionId, Regions } from "../flow/regions.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { Building, Element, type ExpressionId, type Meaning, Payload, Projection, Read, View } from "./expressions.js";
import type { LocalId } from "./locals.js";

// Expression ids describe individual evaluations. A region can be shared by later evaluations. A field has its place by its
// name, so a field that several members of a union have is the same place before and after a test for a member.
export class Places {
    private names: PairIndex;
    // The names of the fields.
    private fields: TextIndex;
    regions: Regions;

    constructor() {
        this.names = new PairIndex();
        this.fields = new TextIndex(0xffff_fff0);
        this.regions = new Regions();
    }

    discardFrom(this: mut<Places>, count: uint32): void {
        while (this.names.count() !== 0 && this.names.leftAt(this.names.count() - 1) >= count) this.names.pop();
    }

    at(id: ExpressionId): RegionId | null {
        const position = this.names.lookup(id.position, 0);
        return position === null ? null : new Id<Region>(position);
    }

    // The place of a local, if somebody has used it.
    local(id: LocalId): RegionId | null { return this.regions.rootAt(id.position + 1); }

    stable(id: ExpressionId): RegionId | null {
        const path = this.at(id);
        return path !== null && this.regions.at(path).uncertain ? null : path;
    }

    // Only the prefix before the first unknown index is certain.
    anchor(place: RegionId): RegionId {
        let root = place;
        while (this.regions.at(root).uncertain) {
            const parent = this.regions.at(root).parent;
            if (parent === null) break;
            root = parent;
        }
        return root;
    }

    field(this: mut<Places>, name: string): uint32 {
        const number = this.fields.intern(name);
        if (number === null) throw new Error("Too many names of fields");
        return number;
    }

    nameOf(field: uint32): string { return this.fields.key(field); }

    // Where the fact stands that an open type has this field. No field has the empty name.
    lesson(this: mut<Places>, base: ExpressionId, name: uint32): RegionId | null {
        const parent = this.stable(base);
        const own = this.field("");
        if (parent === null) return null;
        const field = this.regions.field(parent, name);
        return this.regions.field(field, own);
    }

    record(this: mut<Places>, id: ExpressionId, meaning: Meaning): void {
        let region: RegionId | null = null;
        if (is<Building>(meaning)) region = this.regions.root(0);
        else if (is<Read>(meaning)) region = this.regions.root(meaning.local.position + 1);
        else if (is<View>(meaning)) region = this.at(meaning.base);
        else if (is<Element>(meaning)) {
            const parent = this.at(meaning.base);
            if (parent !== null) region = this.regions.element(parent, meaning.known);
        } else if (is<Projection>(meaning)) {
            const parent = this.at(meaning.base);
            if (parent !== null) region = this.regions.field(parent, meaning.name);
        } else if (is<Payload>(meaning)) {
            const parent = this.at(meaning.base);
            // No field has this name.
            const inside = this.field("*");
            if (parent !== null) region = this.regions.field(parent, inside);
        }
        if (region !== null) this.names.insert(id.position, 0, region.position);
    }
}
