import { onlyNamed } from "./shape.js";
import { Id } from "@base/identity/id";
import { zeros } from "@base/identity/uint32-vector";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import { rolePointer } from "@source/facts";
import { kindArray, kindCallable, kindInterface, kindNever, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { CallableFamily, type CallableForm, Callables } from "../tree/callable.js";
import type { Routine } from "../tree/routine.js";
import { Type } from "../tree/type.js";
import { argumentsOf, typed } from "./application.js";
import { blockKind, nativeBlock, wide } from "./backing.js";
import { fieldAt, fieldRun, inlineCount, opaqueValue, ownStruct, platformOwner, storedHandle } from "./class.js";
import { headStorage } from "./generic/heads.js";
import { Requirements } from "./requirements.js";
import { payloadOf, Scopes, Written } from "./scopes.js";
import { fits, separate, type Shapes } from "./size.js";
import {
    aggregateType,
    armType,
    carrierValue,
    closedCallable,
    closedItem,
    foreignType,
    handleValue,
    plainBinding,
    sequenceType,
    taskType,
    WorkForm,
    workType,
} from "./typing.js";
import { plainType } from "./spelling.js";
import { tagged } from "./union.js";
import { replace } from "lang:storage";

// An inline type is installed only after the layouts of all its fields.
export class Layout {
    readonly shapes: borrow<Shapes, shapes>;
    readonly releasing: Releasing;
    readonly test: boolean;
    private done: Set<uint32>;
    private active: Set<uint32>;
    requests: Requirements;
    cells: Set<uint32>;
    locals: Map<uint32, string[]>;
    executor: string;
    callables: Callables;
    // The function type of each arrow that is a value.
    arrows: Map<uint32, uint32>;
    // The ends of the captures of an arrow, by the arrow.
    environments: Map<uint32, Routine>;
    private signed: Set<uint32>;
    private calls: TypeId[];
    locations: Map<string, Set<uint32>>;
    // The members of policies with an answer that keeps a loan of its receiver. Every caller supplies that loan.
    keptReceivers: Set<uint32>;
    // By member: an answer needs the executor of the caller.
    memberExecutors: Set<uint32>;
    // By the number of a member: a written function that answers it. All of them take their inputs in the same form.
    memberBodies: Map<uint32, uint32>;
    detached: Set<uint32>;
    members: Map<string, uint32>;
    symbols: Set<string>;
    named: Set<uint32>;
    containers: Set<uint32>;
    policies: Set<uint32>;
    structs: TypeId[];
    widths: Set<uint32>;
    rawAddress: boolean;

    constructor(shapes: Shapes, test: boolean) {
        this.shapes = shapes;
        const program: borrow<Program> = shapes.program;
        this.test = test;
        let own = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const row: borrow<ClassLayout | null> = program.classLayout(type);
            if (
                nativeBlock(shapes, type) ||
                separate(shapes, type) ||
                (row !== null && (row.form.reference || wide(shapes, type) || platformOwner(program, type)))
            ) {
                own.replace(i, 1);
            }
        }
        this.releasing = new Releasing(program, shapes.selected.facts, own);
        this.done = new Set<uint32>();
        this.active = new Set<uint32>();
        this.requests = new Requirements();
        this.cells = new Set<uint32>();
        this.locals = new Map<uint32, string[]>();
        this.executor = "";
        this.callables = new Callables();
        this.arrows = new Map<uint32, uint32>();
        this.environments = new Map<uint32, Routine>();
        this.signed = new Set<uint32>();
        this.calls = [];
        this.locations = new Map<string, Set<uint32>>();
        this.keptReceivers = new Set<uint32>();
        this.memberExecutors = new Set<uint32>();
        this.memberBodies = new Map<uint32, uint32>();
        this.detached = new Set<uint32>();
        this.members = new Map<string, uint32>();
        this.symbols = new Set<string>();
        this.named = new Set<uint32>();
        this.containers = new Set<uint32>();
        this.policies = new Set<uint32>();
        this.structs = [];
        this.widths = new Set<uint32>();
        this.rawAddress = false;
    }

    private container(this: mut<Layout>, program: Program, type: TypeId): boolean {
        const recursive = this.releasing.group(type) !== null;
        if (
            recursive &&
            nativeBlock(this.shapes, type) &&
            !program.types.kind(type).same(kindCallable) &&
            !program.types.kind(type).same(kindInterface)
        ) {
            const kind = program.types.kind(type);
            if (!blockKind(kind)) {
                return false;
            }
            if (this.shapes.table.generics.number(program.types.argument(type, 0)) !== null) {
                return true;
            }
            this.containers.insert(type.position);
        }
        return true;
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        const start = this.structs.len();
        const answer = this.physical(program, type);
        return answer !== null && this.complete(program, start) ? answer : null;
    }

    // The type arguments of a struct or of a function class are followed after the physical walk closes.
    private complete(this: mut<Layout>, program: Program, start: uint32): boolean {
        let next = start;
        while (next < this.structs.len() || this.calls.len() !== 0) {
            if (!this.arguments(program, next)) {
                return false;
            }
            next = this.structs.len();
            const calls = replace(this.calls, []);
            for (const call of calls) {
                if (!this.signature(program, call)) {
                    return false;
                }
            }
        }
        return true;
    }

    private signature(this: mut<Layout>, program: Program, type: TypeId): boolean {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            if (this.physical(program, program.types.parameterType(type, i)) === null) {
                return false;
            }
        }
        const result = program.types.resultType(type);
        if (!program.types.kind(result).same(kindNever) && this.physical(program, result) === null) {
            return false;
        }
        const form = closedCallable(this.shapes, type);
        for (const input of form.inputs) {
            this.policy(input.type);
        }
        this.policy(form.output);
        this.family(form);
        const name = form.keyword();
        this.callables.types.set(type.position, name);
        this.callables.forms.set(name, move(form));
        return true;
    }

    // The class of the name exists from its first type on.
    private family(this: mut<Layout>, form: CallableForm): void {
        if (!this.callables.families.containsKey(form.family)) {
            let inputs: string[] = [];
            for (const input of form.inputs) {
                inputs.push(input.form);
            }
            const name = form.family.split(" ")[0];
            this.callables.families.set(form.family, new CallableFamily(name, move(inputs), form.result));
        }
    }

    // Phantom type parameters select declarations without contributing any bytes
    // to an enclosing record. Only follow them after its physical walk closes.
    private arguments(this: mut<Layout>, program: Program, start: uint32): boolean {
        for (let next = start; next < this.structs.len(); next += 1) {
            const owner = this.structs[next];
            if (onlyNamed(this.shapes, owner)) {
                continue;
            }
            const form = this.shapes.table.generics.form(owner);
            for (const use of argumentsOf(program, this.shapes.table.definitions, owner)) {
                const arg = use.actual;
                const named = typed(program, arg) && this.shapes.table.indices.at(arg.position) !== 0;
                if (named && this.physical(program, arg) === null) {
                    return false;
                }
                if (form !== null && this.shapes.table.generics.head(form).serving(use.formal, headStorage) !== null) {
                    this.policy(closedItem(this.shapes, arg));
                }
            }
        }
        return true;
    }

    // The structs inside a closed type that no C# text names, such as Row<string, int> in Map<K, V>.
    private unnamed(this: mut<Layout>, program: Program, type: TypeId): boolean {
        if (this.done.contains(type.position) || this.active.contains(type.position)) {
            return true;
        }
        if (!this.container(program, type)) {
            return false;
        }
        const own = program.types.withoutAbsence(type);
        const union = program.types.kind(own).same(kindUnion);
        this.active.insert(type.position);
        for (let i: uint32 = 0; union && i < program.types.memberCount(own); i += 1) {
            if (this.physical(program, program.types.member(own, i)) === null) {
                return false;
            }
        }
        for (let i: uint32 = 0; !union && i < program.types.argumentCount(own); i += 1) {
            const inside = program.types.argument(own, i);
            if (typed(program, inside) && this.physical(program, inside) === null) {
                return false;
            }
        }
        const extent = program.types.kind(own).same(kindArray) ? program.types.size(program.types.extent(own)) : null;
        if (extent !== null) {
            this.widths.insert(extent);
        }
        const struct = tagged(program, own) || ownStruct(program, own);
        if (struct && !union && !this.fields(program, own)) {
            return false;
        }
        this.active.remove(type.position);
        this.done.insert(type.position);
        if (struct && (own.position === type.position || this.done.insert(own.position))) {
            this.structs.push(own);
        }
        return true;
    }

    private physical(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        if (onlyNamed(this.shapes, type)) {
            return this.unnamed(program, type) ? new Type("void") : null;
        }
        if (this.done.contains(type.position)) {
            return aggregateType(this.shapes, type);
        }
        if (!this.container(program, type)) {
            return null;
        }
        const recursive = this.releasing.group(type) !== null;
        const inside = payloadOf(program, new Written(type, 0));
        if (inside !== null) {
            this.policy(closedItem(this.shapes, inside.type));
            return this.physical(program, inside.type) === null ? null : armType(this.shapes, type);
        }
        if (program.types.kind(type).same(kindCallable)) {
            if (this.signed.insert(type.position)) {
                this.calls.push(type);
            }
            return armType(this.shapes, type);
        }
        const scalar = plainBinding(this.shapes, new Written(type, 0));
        if (scalar !== null) {
            return scalar;
        }
        const task = taskType(this.shapes, type);
        if (task !== null) {
            const payload = program.types.argument(type, 0);
            if (!program.types.kind(payload).same(kindNever) && !this.element(program, task, payload)) {
                return null;
            }
            return task;
        }
        const sequence = sequenceType(this.shapes, type);
        if (sequence !== null) {
            if (!sequence.inlineStorage.isEmpty()) {
                const count = program.types.size(program.types.extent(type));
                if (count === null) {
                    return null;
                }
                this.widths.insert(count);
            }
            if (!this.element(program, sequence, program.types.argument(type, 0))) {
                return null;
            }
            return sequence;
        }
        const carrier = program.types.carrier(type);
        if (carrier !== null) {
            if (this.physical(program, carrier.element) === null) {
                return null;
            }
            return carrierValue(this.shapes, carrier);
        }
        if (platformOwner(program, type)) {
            return foreignType(this.shapes, type);
        }
        const localHandle = handleValue(this.shapes, type);
        if (localHandle !== null) {
            return this.local(program, type, localHandle);
        }
        const union = tagged(program, type);
        if (!union && !ownStruct(program, type)) {
            return null;
        }
        const own = program.types.withoutAbsence(type);
        if (this.done.contains(own.position)) {
            return aggregateType(this.shapes, own);
        }
        if (this.active.contains(own.position)) {
            return recursive ? aggregateType(this.shapes, own) : null;
        }
        this.active.insert(own.position);
        if (union) {
            for (let i: uint32 = 0; i < program.types.memberCount(own); i += 1) {
                const arm = program.types.member(own, i);
                const part = this.physical(program, arm);
                if (part === null) {
                    return null;
                }
            }
        } else if (!this.fields(program, type)) {
            return null;
        }
        this.active.remove(own.position);
        this.done.insert(own.position);
        this.structs.push(own);
        return aggregateType(this.shapes, own);
    }

    private local(this: mut<Layout>, program: Program, type: TypeId, handle: Type): Type | null {
        if (handle.keyword === "object") {
            return handle;
        }
        if (opaqueValue(program, type) || storedHandle(program, type)) {
            for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
                const arg = program.types.argument(type, i);
                if (!this.active.contains(arg.position) && this.physical(program, arg) === null) {
                    return null;
                }
            }
            return handle;
        }
        const arg = program.types.argument(type, 0);
        if (this.physical(program, arg) === null) {
            return null;
        }
        const row: borrow<ClassLayout | null> = program.classLayout(type);
        if (row !== null && rolePointer.same(row.form.runtime)) {
            this.rawAddress = true;
        }
        const width = inlineCount(program, type);
        if (width !== null) {
            if (plainType(program.types.kind(arg)) === null) {
                return null;
            }
            if (this.shapes.table.addressed.inline.contains(type.position) || fits(this.shapes, arg, width)) {
                this.widths.insert(width);
            }
        }
        return handle;
    }

    worker(this: mut<Layout>, program: Program, payload: TypeId, pooled: boolean): Type | null {
        const start = this.structs.len();
        const form = new WorkForm(pooled ? "Entry" : "Dedicated", "");
        let scopes = new Scopes(null);
        const entry = workType(this.shapes, scopes, new Written(payload, 0), form);
        if (!program.types.kind(payload).same(kindNever) && !this.element(program, entry, payload)) {
            return null;
        }
        return this.complete(program, start) ? entry : null;
    }

    private element(this: mut<Layout>, program: Program, container: Type, type: TypeId): boolean {
        if (!this.active.contains(type.position) && this.physical(program, type) === null) {
            return false;
        }
        this.policy(container);
        return true;
    }

    // The name of a container contains the policy of its elements.
    private policy(this: mut<Layout>, item: Type): void {
        const policy = item.policy;
        if (policy !== null) {
            this.policies.insert(policy);
        }
    }

    private fields(this: mut<Layout>, program: Program, type: TypeId): boolean {
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field: Field = fieldAt(program, type, i);
            // The address cell has fixed size. Its target may mention
            // this same aggregate through a loan and a list header.
            if (!field.content.owned() && this.active.contains(field.type.position)) {
                continue;
            }
            const part = this.physical(program, field.type);
            if (part === null) {
                return false;
            }
        }
        return true;
    }
}
