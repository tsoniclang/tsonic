import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Id } from "../../base/identity/id.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { BindingRef, ExpressionRef } from "../../core/bodies/structure.js";
import { type InstanceId, InstanceKey, OverloadKey, RequirementKey } from "../../core/storage/key.js";
import {
    Error,
    is,
    move,
    type ImplicitlyCopyable,
    type borrow,
    type origins,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindRecord, kindUnion, type Kind } from "../../types/domains/domains.js";
import {
    ClassType,
    Claim,
    InterfaceType,
    SelfType,
    Variable,
    type TypeId,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import type { TemplateTypes } from "../../core/bodies/body.js";
import type { ProgramRows, DeclaredField, Program, StaticContract } from "../rows/program.js";
import { Call, Compare } from "../../core/bodies/expressions.js";
import type { End } from "./control/cleanup.js";
import type { Use } from "./control/events.js";
import { Host, type Invocation, type SelectedBody } from "./control/bodies.js";
import type { Selection } from "./publication/select.js";
import { arm } from "../rows/patterns.js";
import { families, SharedShape } from "./families.js";
import { UnionNames } from "./unions.js";

export type Subject = InstanceId | TypeId;

export class EndRequirement implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly fails: boolean;
    constructor(needed: boolean, fails: boolean) {
        this.needed = needed;
        this.fails = fails;
    }
}

// Instantiation can introduce private variables after the written binders
// (in particular for the holes of a type constructor). Only the parameters
// published with the declaration are arguments of a source application.
function parameterOf(program: Program, declaration: DeclarationId, position: uint32): TypeId | null {
    const type = program.types.parameterAt(declaration, position);
    return type === null || program.parameterName(type) === null ? null : type;
}

class DefinitionScope {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Selection, selected>;
    readonly sources: Uint32Vector;

    constructor(program: Program, selected: Selection) {
        this.program = program;
        this.selected = selected;
        this.sources = families(program, selected);
    }

    argument(subject: Subject, parameter: TypeId): TypeId | null {
        const shape = this.program.types.at(parameter).shape;
        if (!is<Variable>(shape) || shape.asked) {
            return null;
        }
        const declared = parameterOf(this.program, shape.declaration, shape.position);
        if (declared === null || !declared.same(parameter)) {
            return null;
        }
        if (is<Id<InstanceKey>>(subject)) {
            const key = this.program.instance(subject).application;
            const owner = this.program.generic(subject);
            if (owner !== null && owner.same(shape.declaration) && shape.position < key.actuals.count) {
                return this.program.at(key.actuals, shape.position);
            }
            const receiver = key.owner;
            return receiver === null ? null : this.member(receiver, shape);
        }
        return this.member(subject, shape);
    }

    private member(subject: TypeId, binder: Variable): TypeId | null {
        const owner = ownerOf(this.program, subject);
        return owner !== null &&
            owner.same(binder.declaration) &&
            binder.position < this.program.types.argumentCount(subject)
            ? this.program.types.argument(subject, binder.position)
            : null;
    }

    end(subject: Subject, parameter: TypeId): EndRequirement {
        const actual = this.argument(subject, parameter);
        if (actual === null) {
            throw new Error("Expected a parameter of this application");
        }
        const fails = this.selected.facts.failures.release(actual);
        return new EndRequirement(fails || this.selected.facts.ends.visible(actual), fails);
    }
}

export class Formal {
    readonly type: TypeId;
    readonly name: string | null;
    readonly contracts: IdList<TypeRow>;
    readonly complete: boolean;

    constructor(program: Program, type: TypeId) {
        this.type = type;
        this.name = program.parameterName(type);
        const facts = program.types.bounds.conditions(type);
        let contracts = new IdList<TypeRow>();
        let complete = true;
        for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
            const shape = program.types.at(rowAt(facts, i).predicate).shape;
            if (is<Claim>(shape)) {
                contracts.append(shape.contract);
            } else {
                complete = false;
            }
        }
        this.contracts = move(contracts);
        this.complete = complete;
    }
}

function ownerOf(program: Program, subject: InstanceId | TypeId | DeclarationId): DeclarationId | null {
    if (is<Id<InstanceKey>>(subject)) {
        return program.generic(subject);
    }
    if (is<Id<TypeRow>>(subject)) {
        const shape = program.types.at(subject).shape;
        if (is<SelfType>(shape)) {
            return shape.owner;
        }
        if (is<ClassType>(shape)) {
            return shape.declaration;
        }
        return is<InterfaceType>(shape) ? shape.declaration : null;
    }
    return subject;
}

// Preserve the selected sites. Definitions supplies the open expressions
// and calls, and the selected body supplies their closed witnesses.
export class OperationSites {
    readonly ends: List<End>;
    readonly copies: List<ExpressionRef>;
    readonly comparisons: List<ExpressionRef>;
    readonly calls: List<ExpressionRef>;

    constructor(body: SelectedBody) {
        let copies = createList<ExpressionRef>();
        let comparisons = createList<ExpressionRef>();
        let calls = createList<ExpressionRef>();
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            if (!row.reachable) {
                continue;
            }
            if (row.copied) {
                appendRow(copies, ref);
            }
            if (is<Compare<Use>>(row.kind)) {
                appendRow(comparisons, ref);
            } else if (is<Call<Use, Invocation>>(row.kind)) {
                appendRow(calls, ref);
            }
        }
        this.ends = body.endingUses();
        this.copies = move(copies);
        this.comparisons = move(comparisons);
        this.calls = move(calls);
    }
}

export class Definitions {
    private readonly scope: origins<DefinitionScope, program | selected>;
    private readonly names: UnionNames;

    constructor(program: Program, selected: Selection) {
        const scope = new DefinitionScope(program, selected);
        this.names = new UnionNames(program, selected);
        this.scope = move(scope);
    }

    fields(declaration: DeclarationId): borrow<List<DeclaredField>, this> {
        const rows: borrow<ProgramRows> = this.scope.program.rows;
        const at = rows.fieldOwners.lookup(declaration.position, 0);
        if (at === null) {
            throw new Error("No field declarations for this owner");
        }
        return rowAt(rows.fieldDeclarations, at);
    }

    receiverParameter(method: DeclarationId, parameter: TypeId): TypeId | null {
        return this.scope.program.rows.receiverParameter(method, parameter);
    }

    formals(subject: InstanceId | TypeId | DeclarationId): List<Formal> {
        let result = createList<Formal>();
        const owner = ownerOf(this.scope.program, subject);
        if (owner !== null) {
            for (let i: uint32 = 0; ; i += 1) {
                const type = parameterOf(this.scope.program, owner, i);
                if (type === null) {
                    break;
                }
                appendRow(result, new Formal(this.scope.program, type));
            }
        }
        return move(result);
    }

    argument(subject: Subject, parameter: TypeId): TypeId | null {
        return this.scope.argument(subject, parameter);
    }

    end(subject: Subject, parameter: TypeId): EndRequirement {
        return this.scope.end(subject, parameter);
    }

    contract(type: TypeId): borrow<StaticContract | null, this> {
        const owner = ownerOf(this.scope.program, type);
        return this.scope.program.rows.contract(owner);
    }

    receiver(id: InstanceId): TypeId | null {
        const body = this.scope.selected.body(id.position, new Host());
        const receiver = body.signature.receiver;
        return receiver === null ? null : body.binding(receiver).declared;
    }

    result(id: InstanceId): TypeId | null {
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : (open.signature ?? open.result);
    }

    operations(id: InstanceId): OperationSites {
        return new OperationSites(this.scope.selected.body(id.position, new Host()));
    }

    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        return this.scope.selected.body(id.position, new Host()).binding(ref).declared;
    }

    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        this.scope.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : open.expressions.at(ref.position);
    }

    private target(id: InstanceId, ref: ExpressionRef): InstanceKey | RequirementKey | OverloadKey | null {
        this.scope.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : rowAt(open.calls, ref.position);
    }

    call(id: InstanceId, ref: ExpressionRef): InstanceKey | null {
        const key = this.target(id, ref);
        return is<InstanceKey>(key) ? key : null;
    }

    requirement(id: InstanceId, ref: ExpressionRef): RequirementKey | null {
        const key = this.target(id, ref);
        return is<RequirementKey>(key) ? key : null;
    }

    private shape(type: TypeId, kind: Kind): origins<SharedShape | null, this> {
        const source = this.scope.sources.at(type.position);
        return source === 0 || !this.scope.program.types.kind(type).same(kind)
            ? null
            : new SharedShape(this.scope.program, new Id<TypeRow>(source - 1));
    }

    union(type: TypeId): origins<SharedShape | null, this> {
        return this.shape(type, kindUnion);
    }

    // The open record that this record comes from: Row<K, V> for { key: string, value: uint32 }.
    record(type: TypeId): origins<SharedShape | null, this> {
        return this.shape(type, kindRecord);
    }

    unionName(type: TypeId): string {
        return this.names.name(this.scope.program, this.scope.selected, this.scope.sources, type);
    }

    armImage(application: InstanceId, union: TypeId, member: TypeId): TypeId | null {
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(application).code.body.rows.template;
        if (open === null || open.armImages === null) {
            return null;
        }
        const image = open.armImages.lookup(union.position, member.position);
        return image === null ? null : new Id<TypeRow>(image);
    }

    arm(to: TypeId, from: TypeId, member: TypeId): TypeId | null {
        return arm(this.scope.program.types, to, from, member);
    }
}
