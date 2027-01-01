import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey } from "@core/storage/key";
import { type Compare, type ExpressionKind } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Declaration } from "@names/declarations/declaration";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import { EndRange, EndValue } from "@program/targets/control/cleanup";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { type Application, applicationOf, openField } from "./application.js";
import { fieldRun, ownStruct } from "./class.js";

// Which parameters of a declaration have a policy: Map<K, V, KItems, VItems>. A parameter has one if a field stores its
// value, if a written body ends, copies or compares it, or if it goes to a declaration that has one at that position.
export class Policies {
    // By declaration and position.
    private rows: PairIndex;

    constructor(program: Program, selected: Selection, source: Definitions) {
        this.rows = new PairIndex();
        // A parameter can reach its storage through another declaration, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (this.rows.count() !== last) {
            last = this.rows.count();
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (!program.types.open(type) && ownStruct(program, type)) {
                    this.fields(program, source, type);
                }
            }
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                if (selected.facts.index.body(i)) {
                    this.body(program, selected, source, new Id<InstanceKey>(i));
                }
            }
        }
    }

    has(declaration: uint32, position: uint32): boolean {
        return this.rows.lookup(declaration, position) !== null;
    }

    private fields(this: mut<Policies>, program: Program, source: Definitions, type: TypeId): void {
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const declared = openField(program, source, type, i);
            if (declared === null) {
                continue;
            }
            if (program.field(program.at(fields, i)).content.owned()) {
                this.stores(program, source, null, declared);
            } else {
                this.names(program, source, null, declared);
            }
        }
    }

    private body(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        id: Id<InstanceKey>,
    ): void {
        const subject = routineSubject(program, selected, id);
        if (subject.count === 0) {
            return;
        }
        const body = selected.body(id.position, new Host());
        const result = source.result(id);
        if (result !== null) {
            this.names(program, source, subject, result);
        }
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const declared = rowAt(body.bindings, i).declared;
            if (declared !== null) {
                this.names(program, source, subject, declared);
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const declared = body.expression(ref).reachable ? source.expression(id, ref) : null;
            if (declared !== null) {
                this.names(program, source, subject, declared);
            }
        }
        this.operations(program, source, subject, body, id);
        this.calls(program, selected, source, subject, body, id);
    }

    // The values that the body itself ends, copies or compares.
    private operations(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject,
        body: SelectedBody,
        id: Id<InstanceKey>,
    ): void {
        const sites = source.operations(id);
        for (let i: uint32 = 0; i < rowCount(sites.ends); i += 1) {
            const end = rowAt(sites.ends, i);
            const root = is<EndValue>(end) ? end.value.root : is<EndRange>(end) ? end.source : null;
            const declared = root === null || is<Id<Declaration>>(root) ? null : source.binding(id, root);
            if (declared !== null) {
                this.stores(program, source, subject, declared);
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.copies); i += 1) {
            const declared = source.expression(id, rowAt(sites.copies, i));
            if (declared !== null) {
                this.stores(program, source, subject, declared);
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.comparisons); i += 1) {
            const left = compared(body, rowAt(sites.comparisons, i));
            const declared = left === null ? null : source.expression(id, left);
            if (declared !== null) {
                this.stores(program, source, subject, declared);
            }
        }
    }

    private calls(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        subject: Subject,
        body: SelectedBody,
        id: Id<InstanceKey>,
    ): void {
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const inner = key.owner;
            if (inner !== null) {
                this.names(program, source, subject, inner);
            }
            const callee = program.rows.generic(target);
            const own = routineSubject(program, selected, target);
            for (let j: uint32 = own.offset; callee !== null && j < own.count; j += 1) {
                if (this.has(callee.position, j - own.offset)) {
                    const argument = program.types.argument(key.actuals, j - own.offset);
                    this.stores(program, source, subject, argument);
                }
            }
        }
    }

    // A value of this type is stored, ended, copied or compared.
    private stores(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        type: TypeId,
    ): void {
        if (!program.types.open(type)) {
            return;
        }
        const shape = program.types.at(type).shape;
        if (is<Variable>(shape)) {
            this.demand(program, subject, type, shape);
            return;
        }
        if (program.types.kind(type).same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                this.stores(program, source, subject, program.types.member(type, i));
            }
            return;
        }
        this.names(program, source, subject, type);
    }

    // The name of a type contains the policies of its elements: ListBlock<K, KItems>, Row<K, V, KItems>.
    private names(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        type: TypeId,
    ): void {
        if (!program.types.open(type) || is<Variable>(program.types.at(type).shape)) {
            return;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                this.names(program, source, subject, program.types.member(type, i));
            }
            return;
        }
        const use: Application | null = applicationOf(program, source, type);
        if (use !== null) {
            for (let i: uint32 = 0; i < use.actuals.len(); i += 1) {
                if (this.has(use.declaration, i)) {
                    this.stores(program, source, subject, use.actuals[i]);
                } else {
                    this.names(program, source, subject, use.actuals[i]);
                }
            }
            return;
        }
        const keeps = kind.same(kindList) || kind.same(kindArray);
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (keeps && i === 0) {
                this.stores(program, source, subject, program.types.argument(type, i));
            } else {
                this.names(program, source, subject, program.types.argument(type, i));
            }
        }
    }

    // get<U>(this: Map<K, U>) names the parameter V of the class as U, so the class gets the policy.
    private demand(
        this: mut<Policies>,
        program: Program,
        subject: Subject | null,
        type: TypeId,
        shape: Variable,
    ): void {
        if (shape.asked) {
            return;
        }
        const owner = subject === null ? null : subject.owner;
        const position = subject === null ? null : subject.position(program, type);
        if (subject !== null && owner !== null && position !== null && position < subject.offset) {
            this.rows.insert(program.types.nominalOwner(owner).position, position, 1);
        } else {
            this.rows.insert(shape.declaration.position, shape.position, 1);
        }
    }
}

function compared(body: SelectedBody, ref: ExpressionRef): ExpressionRef | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    return is<Compare<Use>>(kind) ? kind.left.expression : null;
}
