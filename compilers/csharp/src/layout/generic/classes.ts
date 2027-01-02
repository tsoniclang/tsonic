// The one native declaration of each generic class, record and union, and everything that the spelling of a generic type
// reads: the heads, the requirements of shared and the structs that answer them.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { FromCaller, type Supplier } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import { type Requirement, RequirementId } from "@program/targets/needs/need";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Type } from "../../tree/type.js";
import { formKey, generic, laidOut, openArm, shapeOf, typeOwner } from "../application.js";
import { Asked, type Head, headNumber, Heads, HeadSources } from "./heads.js";
import type { Limits } from "./loading.js";
import { Members } from "./members.js";
import { Policies } from "./policies.js";
import type { GenericSources } from "./sources.js";

export class GenericForm {
    // Null for a record or union that only a function writes, such as { key: K, value: V }.
    readonly own: DeclarationId | null;
    // One of its types, a closed one if there is any. It supplies what the declaration says for all of them.
    type: TypeId;
    stem: string;
    // What one application needs, the struct has for all of them: an end, an executor for it, an interior word.
    flags: Type;

    constructor(own: DeclarationId | null, type: TypeId) {
        this.own = own;
        this.type = type;
        this.stem = "";
        this.flags = new Type("");
    }
}

export class Generics {
    readonly asked: origins<Asked, sources>;
    readonly heads: Heads;
    policies: Policies;
    // By requirement: a definition that hands on what its own caller gave for it.
    private readonly handed: List<Supplier>;
    private readonly program: borrow<Program, sources>;
    private readonly source: borrow<Definitions, sources>;
    private forms: GenericForm[];
    // By type, open or closed: its form plus one.
    private index: Uint32Vector;

    constructor(sources: GenericSources, limits: Limits, style: boolean) {
        const program: borrow<Program> = sources.program;
        const source: borrow<Definitions> = sources.definitions;
        const requirements: borrow<Requirements> = sources.requirements;
        this.program = program;
        this.source = source;
        this.asked = new Asked(requirements, new Members(program, requirements.declared(), style));
        this.heads = new Heads(new HeadSources(program, source, this.asked, limits, style));
        this.policies = new Policies(program, source, this.asked);
        let handed = createList<Supplier>();
        for (let i: uint32 = 0; i < requirements.count(); i += 1) {
            appendRow<Supplier>(handed, new FromCaller(new Id<Requirement>(i)));
        }
        this.handed = move(handed);
        this.forms = [];
        this.index = zeros(program.types.count());
        let known = new Map<uint32, uint32>();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!generic(program, source, type)) {
                continue;
            }
            const key = formKey(program, source, type);
            const old = known.get(key);
            const form = old ?? this.forms.len() + 1;
            if (old === null) {
                this.forms.push(new GenericForm(typeOwner(program, source, type), type));
                known.set(key, form);
            } else if (!laidOut(program, this.forms[form - 1].type) && laidOut(program, type)) {
                this.forms[form - 1].type = type;
            }
            this.index.replace(i, form);
        }
    }

    // The declared union or record behind a type, and the alternative in it.
    pattern(type: TypeId): TypeId {
        const shape = shapeOf(this.program, this.source, type);
        return shape === null ? type : shape.pattern;
    }

    arm(union: TypeId, arm: TypeId): TypeId {
        return openArm(this.program, this.source, union, arm);
    }

    form(type: TypeId): borrow<GenericForm | null, this> {
        const at = this.index.at(type.position);
        return at === 0 ? null : this.forms[at - 1];
    }

    // The number of the declaration, the same for all its applications.
    number(type: TypeId): uint32 | null {
        const at = this.index.at(type.position);
        return at === 0 ? null : at - 1;
    }

    // The struct that declares a type: its form, or the type itself.
    product(type: TypeId): uint32 {
        const form = this.number(type);
        return form === null ? type.position : this.program.types.count() + form;
    }

    count(): uint32 {
        return this.forms.len();
    }

    at(number: uint32): borrow<GenericForm, this> {
        return this.forms[number];
    }

    name(this: mut<Generics>, number: uint32, stem: string): void {
        this.forms[number].stem = stem;
    }

    flag(this: mut<Generics>, number: uint32, flags: owned<Type>): void {
        this.forms[number].flags = move(flags);
    }

    head(form: GenericForm): borrow<Head, this> {
        return this.heads.at(this.headNumber(form));
    }

    headNumber(form: GenericForm): uint32 {
        const own = form.own;
        const head = own === null ? this.heads.ofShape(this.pattern(form.type)) : this.heads.number(own);
        if (head === null) {
            throw new Error("A declaration without its head");
        }
        return head;
    }

    handedOn(requirement: RequirementId): borrow<Supplier, this> {
        return rowAt(this.handed, requirement.position);
    }

    // Map<K, V, KItems, VItems>, as the declaration itself writes it.
    definition(form: GenericForm): string {
        const names = this.head(form).names();
        return names.len() === 0 ? form.stem : `${form.stem}<${names.join(", ")}>`;
    }

    // The head of a function, without the parameters of its class. Null for one without parameters of its own.
    routine(id: Id<InstanceKey>): borrow<Head | null, this> {
        const number = this.routineNumber(id);
        return number === null ? null : this.heads.at(number);
    }

    routineNumber(id: Id<InstanceKey>): uint32 | null {
        const own = this.program.generic(id);
        return own === null ? null : this.heads.number(own);
    }
}
