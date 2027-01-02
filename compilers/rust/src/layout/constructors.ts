import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey } from "@core/storage/key";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { BoundEntry, ClassType, ConstructorType, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";

// The marker identifies the constructor, including hole order. Captures
// belong to the application of the marker, never to its identity.
export class Constructors {
    private templates: IdList<TypeRow>;
    private representatives: IdList<TypeRow>;
    private markers: PairIndex;
    private domains: PairIndex;
    private owners: PairIndex;

    constructor(program: Program, selected: Selection, types: IdList<TypeRow>) {
        this.templates = new IdList<TypeRow>();
        this.representatives = new IdList<TypeRow>();
        this.markers = new PairIndex();
        this.domains = new PairIndex();
        this.owners = new PairIndex();
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            const type = types.at(i);
            const shape = program.types.at(type).shape;
            if (is<ClassType>(shape)) {
                const layout = program.classLayout(type);
                if (layout !== null && layout.form.external === null) {
                    this.owners.insert(shape.declaration.position, 0, type.position);
                }
            }
        }
        let paths = new PairIndex();
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            const type = types.at(i);
            const head = program.types.at(type).shape;
            if (is<ClassType>(head)) {
                for (let j: uint32 = 0; j < head.actuals.count; j += 1) {
                    this.record(program, paths, program.types.argument(head.actuals, j));
                }
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const subject = routineSubject(program, selected, new Id<InstanceKey>(i));
            for (let j: uint32 = 0; j < subject.count; j += 1) {
                this.record(program, paths, subject.actual(program, j));
            }
        }
    }

    field(program: Program, head: Variable): TypeId | null {
        const position = this.owners.lookup(head.declaration.position, 0);
        if (position === null || head.asked) {
            return null;
        }
        const owner = new Id<TypeRow>(position);
        if (head.position >= program.types.argumentCount(owner)) {
            return null;
        }
        const actual = program.types.argument(owner, head.position);
        return this.marker(actual) === null ? null : actual;
    }

    heads(): borrow<IdList<TypeRow>, this> {
        return this.templates;
    }

    arities(): borrow<IdList<TypeRow>, this> {
        return this.representatives;
    }

    owner(shape: ClassType): TypeId | null {
        const at = this.owners.lookup(shape.declaration.position, 0);
        return at === null ? null : new Id<TypeRow>(at);
    }

    private record(this: mut<Constructors>, program: Program, paths: mut<PairIndex>, id: TypeId): void {
        const head = program.types.at(id).shape;
        if (!is<ConstructorType>(head) || this.markers.lookup(id.position, 0) !== null) {
            return;
        }
        const output = program.types.at(head.template).shape;
        if (!is<ClassType>(output) || this.owner(output) === null) {
            return;
        }
        const initial = paths.count() + 1;
        const path = paths.insert(0, head.declaration.position, initial);
        let key = path ?? initial;
        for (let i: uint32 = 0; i < output.actuals.count; i += 1) {
            const actual = program.types.argument(output.actuals, i);
            const shape = program.types.at(actual).shape;
            if (is<BoundEntry>(shape) && shape.depth !== 0) {
                return;
            }
            const entry: uint32 = is<BoundEntry>(shape) ? shape.position + 1 : 0;
            const next = paths.count() + 1;
            key = paths.insert(key, entry, next) ?? next;
        }
        const index = this.markers.insert(key, 1, this.templates.count());
        const marker = index ?? this.templates.count();
        if (index === null) {
            this.templates.append(id);
        }
        this.markers.insert(id.position, 0, marker);
        if (this.domains.insert(head.entries.count, 0, this.representatives.count()) === null) {
            this.representatives.append(id);
        }
    }

    marker(id: TypeId): TypeId | null {
        const index = this.markers.lookup(id.position, 0);
        return index === null ? null : this.templates.at(index);
    }

    domain(count: uint32): uint32 {
        const index = this.domains.lookup(count, 0);
        if (index === null) {
            throw new Error("No Rust constructor for this application domain");
        }
        return index;
    }
}
