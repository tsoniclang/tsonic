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
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { TypeContents } from "@program/types/type-contents";
import { kindCallable, kindInterface, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";
import { ownStruct } from "./class.js";
import type { Generics } from "./generic/classes.js";
import type { Fields } from "./generic/fields.js";
import type { Choice, Terms } from "./generic/terms.js";
import { NativeOrigins } from "./loan.js";
import { shaped, tagged } from "./union.js";
import type { Views } from "./view.js";

function erasedWord(program: Program, contents: TypeContents, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return (kind.same(kindCallable) || kind.same(kindInterface)) && contents.changes(type);
}

// Whether the type names other types in its brackets: a list, a class, a record.
function applied(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return !kind.same(kindUnion) && !kind.same(kindCallable) && program.types.applied(type);
}

// What one field needs, in the order of its spelling: zero for a loan, otherwise one more than a struct. Every struct is
// described by its declaration. The loans inside of an argument belong to the argument, so a parameter adds none.
class Needs {
    readonly program: borrow<Program, program>;
    readonly generics: borrow<Generics, generics>;
    readonly fields: borrow<Fields, fields>;
    readonly terms: borrow<Terms, terms>;
    readonly views: borrow<Views, views>;
    readonly contents: borrow<TypeContents, contents>;
    parts: Uint32Vector;

    constructor(
        program: Program,
        generics: Generics,
        fields: Fields,
        terms: Terms,
        views: Views,
        contents: TypeContents,
    ) {
        this.program = program;
        this.generics = generics;
        this.fields = fields;
        this.terms = terms;
        this.views = views;
        this.contents = contents;
        this.parts = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Needs>, type: TypeId): void {
        const program: borrow<Program> = this.program;
        if (is<Variable>(program.types.at(type).shape)) {
            return;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindInterface) && this.views.receivers(type) !== 0) {
            this.parts.append(type.position + 1);
            return;
        }
        if (this.terms.has(type)) {
            // The alias has the origins that any of its structs has.
            if (this.chosen(type) !== 0) {
                this.parts.append(0);
            }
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
            this.parts.append(this.generics.first(type).position + 1);
        } else if (new NativeOrigins(program, type).changes) {
            this.parts.append(0);
        }
        if (own && shaped(program, type)) {
            const count = this.generics.parameters(type).count();
            for (let i: uint32 = 0; i < count; i += 1) {
                this.add(this.generics.argument(type, i));
            }
            return;
        }
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                this.add(program.types.member(type, i));
            }
            return;
        }
        for (let i: uint32 = 0; applied(program, type) && i < program.types.argumentCount(type); i += 1) {
            this.add(program.types.argument(type, i));
        }
    }

    chosen(type: TypeId): uint32 {
        const choices: borrow<List<Choice>> = this.terms.at(this.terms.number(type)).choices;
        for (let i: uint32 = 0; i < rowCount(choices); i += 1) {
            const choice = rowAt(choices, i).type;
            if (this.views.receivers(choice) !== 0 || erasedWord(this.program, this.contents, choice)) {
                return 1;
            }
        }
        return 0;
    }
}

function alternativesOf(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindInterface) || tagged(program, type);
}

function describe(needs: mut<Needs>, starts: mut<Uint32Vector>, type: TypeId): void {
    const program: borrow<Program> = needs.program;
    const count = needs.views.receivers(type);
    if (count !== 0) {
        for (let i: uint32 = 0; i < count; i += 1) {
            const concrete = needs.views.subject(type, i);
            starts.append(needs.parts.count());
            needs.add(concrete);
        }
        return;
    }
    if (tagged(program, type)) {
        const pattern = needs.generics.pattern(type);
        for (let i: uint32 = 0; i < program.types.memberCount(pattern); i += 1) {
            starts.append(needs.parts.count());
            needs.add(program.types.member(pattern, i));
        }
        return;
    }
    for (let i: uint32 = 0; i < needs.fields.count(type); i += 1) {
        starts.append(needs.parts.count());
        if (needs.fields.at(type, i).content.mutable()) {
            needs.parts.append(0);
        }
        needs.add(needs.fields.declared(type, i));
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
    private readonly needs: origins<Needs, program | generics | fields | terms | views | contents>;
    // By field: where its parts start. By type: its first field.
    private readonly starts: Uint32Vector;
    private readonly fields: Uint32Vector;
    private readonly circles: Circles;
    // By type: how many it adds itself, and how many its header has.
    private owned: Uint32Vector;
    private totals: Uint32Vector;

    constructor(
        program: Program,
        generics: Generics,
        content: Fields,
        terms: Terms,
        views: Views,
        contents: TypeContents,
    ) {
        const count = program.types.count();
        let needs = new Needs(program, generics, content, terms, views, contents);
        let starts = new Uint32Vector(0xffff_ffff);
        let fields = new Uint32Vector(0xffff_ffff);
        let graph = new Graph(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            fields.append(starts.count());
            const plain = !ownStruct(program, type) || (!tagged(program, type) && !content.has(type));
            if (!generics.first(type).same(type) || (views.receivers(type) === 0 && plain)) {
                continue;
            }
            const first = needs.parts.count();
            describe(needs, starts, type);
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

    // All applications of a declaration have its positions. A sequence or a function value has those of an alias.
    private of(type: TypeId): TypeId {
        return this.needs.generics.first(type);
    }

    // The alternatives of an application can stand in another order than those of its declaration.
    private row(union: TypeId, position: uint32): uint32 {
        const program: borrow<Program> = this.needs.program;
        if (!tagged(program, union)) {
            return position;
        }
        const generics: borrow<Generics> = this.needs.generics;
        const pattern = generics.pattern(union);
        const arm = generics.image(pattern, union, program.types.member(union, position));
        for (let i: uint32 = 0; i < program.types.memberCount(pattern); i += 1) {
            if (arm !== null && program.types.member(pattern, i).same(arm)) {
                return i;
            }
        }
        throw new Error("An alternative that the declaration of its union does not decide");
    }

    count(type: TypeId): uint32 {
        if (this.needs.terms.has(type)) {
            return this.needs.chosen(type);
        }
        return this.totals.at(this.of(type).position);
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

    overlaps(source: TypeId, field: uint32, position: uint32): boolean {
        const type = this.of(source);
        if (this.circles.of(type.position) === null || alternativesOf(this.needs.program, type)) {
            return false;
        }
        const count = this.fields.at(type.position + 1) - this.fields.at(type.position);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (i !== field && this.gives(type, i, position)) {
                return true;
            }
        }
        return false;
    }

    supplies(type: TypeId, field: uint32, position: uint32): boolean {
        return this.gives(this.of(type), this.row(type, field), position);
    }

    private gives(type: TypeId, field: uint32, position: uint32): boolean {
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

    separate(source: TypeId): boolean {
        const type = this.of(source);
        const width = this.count(type);
        if (width === 0 || !alternativesOf(this.needs.program, type)) {
            return false;
        }
        let found = false;
        const count = this.fields.at(type.position + 1) - this.fields.at(type.position);
        for (let i: uint32 = 0; i < count; i += 1) {
            for (let j: uint32 = 0; j < width; j += 1) {
                if (this.gives(type, i, j)) {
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
        for (let i: uint32 = 0; i < this.needs.fields.count(type); i += 1) {
            if (this.needs.fields.at(type, i).step.position === step) {
                return i;
            }
        }
        return null;
    }

    // The position in the struct of a position in the type of one of its fields.
    inField(source: TypeId, position: uint32, offset: uint32): uint32 {
        const type = this.of(source);
        const field = this.row(source, position);
        const group = this.circles.of(type.position);
        const row = this.fields.at(type.position) + field;
        let base = this.fieldStart(type, row);
        let rest = offset;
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
        const field = alternativesOf(program, found.type) ? "arm" : this.needs.fields.at(found.type, found.field).name;
        return found.part === 0
            ? field
            : concat(concat(field, "_"), this.stem(new Id<TypeRow>(found.part - 1), found.rest));
    }

    // table_origin, or options_table_origin for a loan that the struct in the field declares.
    name(source: TypeId, position: uint32): string {
        const type = this.of(source);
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
