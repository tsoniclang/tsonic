import { Circles } from "@base/order/circles";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import {
    type borrow,
    Error,
    is,
    move,
    type mut,
    type origins,
    type ImplicitlyCopyable,
    type uint32,
} from "@platform/core";
import { rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import type { Layout } from "./layout.js";
import type { Views } from "./view.js";
import type { TypeContents } from "@program/types/type-contents";
import { kindCallable, kindInterface, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";
import { fieldAt, fieldRun, ownStruct, openField } from "./class.js";
import { open } from "./generic.js";
import { NativeOrigins } from "./loan.js";
import { tagged } from "./union.js";

function erasedWord(program: Program, contents: TypeContents, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return (kind.same(kindCallable) || kind.same(kindInterface)) && contents.changes(type);
}

function inside(program: Program, type: TypeId, union: boolean, position: uint32): TypeId {
    return union ? program.types.member(type, position) : program.types.argument(type, position);
}

// What one field needs, in the order of its spelling: zero for a loan, otherwise one more than a struct.
class Needs {
    readonly program: borrow<Program, program>;
    readonly contents: borrow<TypeContents, layout>;
    readonly views: borrow<Views, layout>;
    parts: Uint32Vector;

    constructor(program: Program, layout: Layout) {
        this.program = program;
        this.contents = layout.selected.facts.contents;
        this.views = layout.views;
        this.parts = new Uint32Vector(0xffff_ffff);
    }

    // The declared type is beside the closed one. It is null inside a type that no class parameter reaches.
    add(this: mut<Needs>, source: Definitions, declared: TypeId | null, type: TypeId): void {
        const program: borrow<Program> = this.program;
        const pattern = declared !== null && program.types.at(declared).open ? declared : null;
        if (pattern !== null && is<Variable>(program.types.at(pattern).shape)) {
            return;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindInterface) && this.views.receivers(type) !== 0) {
            this.parts.append(type.position + 1);
            return;
        }
        if (kind.same(kindCallable) || kind.same(kindInterface)) {
            if (erasedWord(program, this.contents, type)) {
                this.parts.append(0);
            }
            return;
        }
        const own = ownStruct(program, type);
        if (own) {
            this.parts.append(type.position + 1);
        } else if (new NativeOrigins(program, type).changes) {
            this.parts.append(0);
        }
        const shape = own ? (source.record(type) ?? source.union(type)) : null;
        if (shape !== null) {
            this.shaped(source, shape, pattern, type);
            return;
        }
        if (own && program.classLayout(type) === null) {
            return;
        }
        const union = kind.same(kindUnion);
        if (!union && !open(kind)) {
            return;
        }
        const count: uint32 = union ? program.types.memberCount(type) : program.types.argumentCount(type);
        const counted: uint32 =
            pattern === null
                ? 0
                : union
                  ? program.types.memberCount(pattern)
                  : open(program.types.kind(pattern))
                    ? program.types.argumentCount(pattern)
                    : 0;
        for (let i: uint32 = 0; i < count; i += 1) {
            const inner = pattern === null || counted !== count ? null : inside(this.program, pattern, union, i);
            const actual = inside(this.program, type, union, i);
            this.add(source, inner, actual);
        }
    }

    private shaped(this: mut<Needs>, source: Definitions, shape: SharedShape, open: TypeId | null, type: TypeId): void {
        for (let i: uint32 = 0; i < rowCount(shape.parameters); i += 1) {
            const actual = shape.argument(type, i);
            if (actual !== null) {
                this.add(source, open === null ? null : shape.argument(open, i), actual);
            }
        }
    }
}

function alternativesOf(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindInterface) || tagged(program, type);
}

function describe(
    program: Program,
    source: Definitions,
    needs: mut<Needs>,
    starts: mut<Uint32Vector>,
    type: TypeId,
): void {
    const count = needs.views.receivers(type);
    if (count !== 0) {
        for (let i: uint32 = 0; i < count; i += 1) {
            const concrete = needs.views.subject(type, i);
            starts.append(needs.parts.count());
            needs.add(source, null, concrete);
        }
        return;
    }
    if (tagged(program, type)) {
        const family = source.union(type);
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            starts.append(needs.parts.count());
            needs.add(source, family === null ? null : source.arm(family.pattern, type, arm), arm);
        }
        return;
    }
    for (let i: uint32 = 0; i < fieldRun(program, type).count; i += 1) {
        const field = fieldAt(program, type, i);
        starts.append(needs.parts.count());
        if (field.content.mutable()) {
            needs.parts.append(0);
        }
        needs.add(source, openField(program, source, type, i), field.type);
    }
}

// The struct with the field that a position comes from, and its part in that field.
class Found implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly field: uint32;
    readonly part: uint32;
    // The position in the struct of that part.
    readonly rest: uint32;

    constructor(type: TypeId, field: uint32, part: uint32, rest: uint32) {
        this.type = type;
        this.field = field;
        this.part = part;
        this.rest = rest;
    }
}

// The loans for change inside a type, each with an origin parameter of its own. The structs of a cycle have the same ones.
export class Changes {
    private readonly needs: origins<Needs, program | layout>;
    // By field: where its parts start. By type: its first field.
    private readonly starts: Uint32Vector;
    private readonly fields: Uint32Vector;
    private readonly circles: Circles;
    // By type: how many it adds itself, and how many its header has.
    private owned: Uint32Vector;
    private totals: Uint32Vector;

    constructor(program: Program, layout: Layout, source: Definitions) {
        const count = program.types.count();
        let needs = new Needs(program, layout);
        let starts = new Uint32Vector(0xffff_ffff);
        let fields = new Uint32Vector(0xffff_ffff);
        let graph = new Graph(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            fields.append(starts.count());
            if (
                program.types.at(type).open ||
                (layout.views.receivers(type) === 0 &&
                    (!ownStruct(program, type) || (!tagged(program, type) && program.fieldsOf(type) === null)))
            ) {
                continue;
            }
            const first = needs.parts.count();
            describe(program, source, needs, starts, type);
            for (let j = first; j < needs.parts.count(); j += 1) {
                const part = needs.parts.at(j);
                if (part !== 0) {
                    graph.connect(i, part - 1);
                }
            }
        }
        fields.append(starts.count());
        starts.append(needs.parts.count());
        this.circles = new Circles(graph);
        this.starts = move(starts);
        this.fields = move(fields);
        this.needs = move(needs);
        this.owned = zeros(count);
        this.totals = zeros(count);
        this.settle(count);
    }

    // A struct can come before the ones in its fields, so repeat until no number changes.
    private settle(this: mut<Changes>, count: uint32): void {
        let moved = true;
        while (moved) {
            moved = false;
            let groups = zeros(count);
            for (let i: uint32 = 0; i < count; i += 1) {
                let own: uint32 = 0;
                const group = this.circles.of(i);
                const until = this.fields.at(i + 1);
                const alternatives =
                    this.fields.at(i) !== until && alternativesOf(this.needs.program, new Id<TypeRow>(i));
                for (let field = this.fields.at(i); field < until; field += 1) {
                    let width: uint32 = 0;
                    for (let at = this.starts.at(field); at < this.starts.at(field + 1); at += 1) {
                        width += this.size(group, this.needs.parts.at(at));
                    }
                    if (!alternatives) {
                        own += width;
                    } else if (width > own) {
                        own = width;
                    }
                }
                this.owned.replace(i, own);
                if (group !== null) {
                    const sum = groups.at(group);
                    groups.replace(group, sum + own);
                }
            }
            for (let i: uint32 = 0; i < count; i += 1) {
                const group = this.circles.of(i);
                const total: uint32 = group === null ? this.owned.at(i) : groups.at(group);
                if (total !== this.totals.at(i)) {
                    this.totals.replace(i, total);
                    moved = true;
                }
            }
        }
    }

    private first(type: uint32): uint32 {
        return this.starts.at(this.fields.at(type));
    }

    // How many positions a part adds. A struct of the same cycle adds none, because it takes the ones of the whole.
    private size(group: uint32 | null, part: uint32): uint32 {
        if (part === 0) {
            return 1;
        }
        return this.turns(group, part) ? 0 : this.totals.at(part - 1);
    }

    private turns(group: uint32 | null, part: uint32): boolean {
        return part !== 0 && this.within(group, part - 1);
    }

    private within(group: uint32 | null, type: uint32): boolean {
        const other = this.circles.of(type);
        return group !== null && other !== null && other === group;
    }

    // How many positions the earlier structs of the same cycle add.
    private before(type: TypeId): uint32 {
        const group = this.circles.of(type.position);
        let sum: uint32 = 0;
        for (let i: uint32 = 0; group !== null && i < type.position; i += 1) {
            if (this.within(group, i)) {
                sum += this.owned.at(i);
            }
        }
        return sum;
    }

    count(type: TypeId): uint32 {
        return this.totals.at(type.position);
    }

    private fieldStart(type: TypeId, row: uint32): uint32 {
        const group = this.circles.of(type.position);
        let base = this.before(type);
        if (!alternativesOf(this.needs.program, type)) {
            for (let at = this.first(type.position); at < this.starts.at(row); at += 1) {
                base += this.size(group, this.needs.parts.at(at));
            }
        }
        return base;
    }

    overlaps(type: TypeId, field: uint32, position: uint32): boolean {
        if (this.circles.of(type.position) === null || alternativesOf(this.needs.program, type)) {
            return false;
        }
        const count = this.fields.at(type.position + 1) - this.fields.at(type.position);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (i !== field && this.supplies(type, i, position)) {
                return true;
            }
        }
        return false;
    }

    supplies(type: TypeId, field: uint32, position: uint32): boolean {
        const group = this.circles.of(type.position);
        const row = this.fields.at(type.position) + field;
        let base = this.fieldStart(type, row);
        for (let at = this.starts.at(row); at < this.starts.at(row + 1); at += 1) {
            const part = this.needs.parts.at(at);
            if (this.turns(group, part)) {
                return position < this.count(type);
            }
            const length = this.size(group, part);
            if (position >= base && position < base + length) {
                return true;
            }
            base += length;
        }
        return false;
    }

    separate(type: TypeId): boolean {
        const width = this.count(type);
        if (width === 0 || !alternativesOf(this.needs.program, type)) {
            return false;
        }
        let found = false;
        const count = this.fields.at(type.position + 1) - this.fields.at(type.position);
        for (let i: uint32 = 0; i < count; i += 1) {
            for (let j: uint32 = 0; j < width; j += 1) {
                if (this.supplies(type, i, j)) {
                    if (found) {
                        return true;
                    }
                    found = true;
                    break;
                }
            }
        }
        return false;
    }

    field(type: TypeId, step: uint32): uint32 | null {
        const count = this.fields.at(type.position + 1) - this.fields.at(type.position);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (fieldAt(this.needs.program, type, i).step.position === step) {
                return i;
            }
        }
        return null;
    }

    // The position in the struct of a position in the type of one of its fields.
    inField(type: TypeId, field: uint32, position: uint32): uint32 {
        const group = this.circles.of(type.position);
        const row = this.fields.at(type.position) + field;
        let base = this.fieldStart(type, row);
        let rest = position;
        for (let at = this.starts.at(row); at < this.starts.at(row + 1); at += 1) {
            const part = this.needs.parts.at(at);
            const size: uint32 = part === 0 ? 1 : this.totals.at(part - 1);
            if (rest < size) {
                return this.turns(group, part) ? rest : base + rest;
            }
            rest -= size;
            base += this.size(group, part);
        }
        throw new Error("A field without this loan for change");
    }

    private find(type: TypeId, position: uint32): Found {
        const group = this.circles.of(type.position);
        let rest = position;
        const start: uint32 = group === null ? type.position : 0;
        const end: uint32 = group === null ? type.position + 1 : this.totals.count();
        for (let i = start; i < end; i += 1) {
            const here = i === type.position || this.within(group, i);
            if (!here) {
                continue;
            }
            if (rest >= this.owned.at(i)) {
                rest -= this.owned.at(i);
                continue;
            }
            const alternatives = alternativesOf(this.needs.program, new Id<TypeRow>(i));
            const index = rest;
            for (let row = this.fields.at(i); row < this.fields.at(i + 1); row += 1) {
                if (alternatives) {
                    rest = index;
                }
                for (let at = this.starts.at(row); at < this.starts.at(row + 1); at += 1) {
                    const part = this.needs.parts.at(at);
                    const size = this.size(group, part);
                    if (rest < size) {
                        return new Found(new Id<TypeRow>(i), row - this.fields.at(i), part, rest);
                    }
                    rest -= size;
                }
            }
        }
        throw new Error("A struct without this loan for change");
    }

    private stem(type: TypeId, position: uint32): string {
        const found = this.find(type, position);
        const program: borrow<Program> = this.needs.program;
        const field = alternativesOf(program, found.type) ? "arm" : fieldAt(program, found.type, found.field).name;
        return found.part === 0
            ? field
            : concat(concat(field, "_"), this.stem(new Id<TypeRow>(found.part - 1), found.rest));
    }

    // table_origin, or options_table_origin for a loan that the struct in the field declares.
    name(type: TypeId, position: uint32): string {
        const stem = this.stem(type, position);
        let same: uint32 = 1;
        for (let i: uint32 = 0; i < position; i += 1) {
            if (this.stem(type, i) === stem) {
                same += 1;
            }
        }
        return concat(same === 1 ? stem : concat(stem, decimal(same)), "_origin");
    }

    erased(type: TypeId): boolean {
        return this.needs.views.receivers(type) === 0 && erasedWord(this.needs.program, this.needs.contents, type);
    }
}
