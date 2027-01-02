import type { SelectedBody } from "@program/targets/control/bodies";
import type { RequirementKey } from "@core/storage/key";
import { interfaceOf, memberPosition } from "@program/targets/needs/range";
import { classSubject } from "@program/targets/parameters/subject";
import { ScalarSet } from "@types/builtins/open-numbers";
import type { IdList } from "@base/identity/list";
import type { Groups } from "@program/targets/needs/groups";
import type { Parameter } from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import { is, move, type borrow, type owned, Error, type mut, type uint32 } from "@platform/core";
import { PairIndex } from "@base/identity/pair-index";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { concat } from "../platform/format.js";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindNominal, kindString, kindCallable, kindRecord, kindUnion } from "@types/domains/domains";
import { Together, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";

// Rust requires every struct parameter to occur in storage. In particular, a
// typed index whose sole field is a number must retain its nominal identity.
// A structural alias uses the identity of its open variables, which may
// have different declarations and coincident actual types.
export function includesSlot(program: Program, type: TypeId, slot: TypeId): boolean {
    if (type.same(slot)) {
        return true;
    }
    if (!program.types.open(type) || is<Variable>(program.types.at(type).shape)) {
        return false;
    }
    const kind = program.types.kind(type);
    if (kind.same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            if (includesSlot(program, program.types.parameterType(type, i), slot)) {
                return true;
            }
        }
        return includesSlot(program, program.types.resultType(type), slot);
    }
    const union = kind.same(kindUnion);
    if (!union && !program.types.applied(type)) {
        return false;
    }
    const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = union ? program.types.member(type, i) : program.types.argument(type, i);
        if (includesSlot(program, child, slot)) {
            return true;
        }
    }
    return false;
}

function readSignature(program: Program, type: TypeId, slot: TypeId): boolean {
    if (!program.types.kind(type).same(kindCallable) || includesSlot(program, program.types.resultType(type), slot)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
        const arg = program.types.parameterType(type, i);
        if (includesSlot(program, arg, slot) && (!arg.same(slot) || !program.types.parameterAccess(type, i).read())) {
            return false;
        }
    }
    return true;
}

// The contract owns the argument position, even if two applied
// parameters have the same image in the calling declaration.
export function contractRead(program: Program, type: TypeId, position: uint32): boolean {
    const owner = interfaceOf(program, type);
    if (owner === null) {
        return false;
    }
    const role = program.contract(owner.declaration);
    if (role === null) {
        return false;
    }
    const slot = program.types.parameterAt(owner.declaration, position);
    if (slot === null) {
        return false;
    }
    let used = false;
    for (let i: uint32 = 0; i < rowCount(role.members); i += 1) {
        const signature = rowAt(role.members, i).signature;
        if (includesSlot(program, signature, slot)) {
            if (!readSignature(program, signature, slot)) {
                return false;
            }
            used = true;
        }
    }
    return used;
}

export function memberRead(program: Program, key: RequirementKey, input: uint32): uint32 | null {
    const owner = interfaceOf(program, key.contract);
    if (owner === null) {
        return null;
    }
    const role = program.contract(owner.declaration);
    if (role === null) {
        return null;
    }
    const signature = rowAt(role.members, memberPosition(program, key)).signature;
    const type = program.types.parameterType(signature, input);
    const term = program.types.at(type).shape;
    return is<Variable>(term) &&
        term.declaration.same(owner.declaration) &&
        contractRead(program, key.contract, term.position)
        ? term.position
        : null;
}

export function callbackRead(program: Program, type: TypeId, slot: TypeId): boolean {
    if (!program.types.kind(type).same(kindRecord)) {
        return false;
    }
    let used = false;
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const field = program.types.argument(type, i);
        if (includesSlot(program, field, slot)) {
            if (!readSignature(program, field, slot)) {
                return false;
            }
            used = true;
        }
    }
    return used;
}

// A borrow of a bare parameter has no storage of its own. A borrowed
// container still needs the layout of its element, as does an owned field.
// Determine the two roles before looking at a concrete substitution. A
// parameter used only through shared references can be unsized itself.
export function storageRole(program: Program, body: SelectedBody, type: TypeId): boolean {
    const result = body.signature.result;
    if (storesSlot(program, result.type, result.mode.read(), type)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const binding = rowAt(body.bindings, i);
        const material = !binding.temporary || program.types.kind(binding.type).same(kindNominal);
        if (material && storesSlot(program, binding.type, binding.mode.read(), type)) {
            return true;
        }
    }
    return false;
}

function storesSlot(program: Program, type: TypeId, read: boolean, slot: TypeId): boolean {
    if ((read && (optionalPayload(program, type) ?? type).same(slot)) || callbackRead(program, type, slot)) {
        return false;
    }
    if (!program.types.kind(type).same(kindRecord)) {
        return includesSlot(program, type, slot);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const field = program.types.argument(type, i);
        if (storesSlot(program, field, program.types.fieldAccess(type, i).read(), slot)) {
            return true;
        }
    }
    return false;
}

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null;
}

export function nullable(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (absence(program, program.types.member(type, i))) {
            return true;
        }
    }
    return false;
}

// Within a canonical union, slots 0 and 1 are its two types. Each remaining slot names a payload.
export class UnionNames {
    private positions: PairIndex;
    private words: List<string>;

    constructor() {
        this.positions = new PairIndex();
        this.words = createList<string>();
    }

    private bind(this: mut<UnionNames>, root: TypeId, slot: uint32, index: uint32): void {
        if (this.positions.insert(root.position, slot, index) !== null) {
            throw new Error("Duplicate Rust union name");
        }
    }

    private put(this: mut<UnionNames>, root: TypeId, slot: uint32, name: owned<string>): void {
        const index = rowCount(this.words);
        this.bind(root, slot, index);
        appendRow(this.words, name);
    }

    define(this: mut<UnionNames>, root: TypeId, name: owned<string>, loan: owned<string>): void {
        this.put(root, 0, name);
        this.put(root, 1, loan);
    }

    add(this: mut<UnionNames>, root: TypeId, arm: TypeId, name: owned<string>): void {
        this.put(root, arm.position + 2, name);
    }

    private index(root: TypeId, slot: uint32): uint32 {
        const index = this.positions.lookup(root.position, slot);
        if (index === null) {
            throw new Error("Missing Rust union name");
        }
        return index;
    }

    alias(this: mut<UnionNames>, root: TypeId, representative: TypeId): void {
        const name = this.index(representative, 0);
        const loan = this.index(representative, 1);
        this.bind(root, 0, name);
        this.bind(root, 1, loan);
    }

    aliasArm(this: mut<UnionNames>, root: TypeId, arm: TypeId, representative: TypeId, member: TypeId): void {
        const index = this.index(representative, member.position + 2);
        this.bind(root, arm.position + 2, index);
    }

    private get(program: Program, union: TypeId, slot: uint32): borrow<string, this> {
        const index = this.index(program.types.withoutAbsence(union), slot);
        return rowAt(this.words, index);
    }

    name(program: Program, union: TypeId, loan: boolean): borrow<string, this> {
        return this.get(program, union, loan ? 1 : 0);
    }

    path(program: Program, union: TypeId, loan: boolean): string {
        return concat("crate::tsonic_types::", this.name(program, union, loan));
    }

    variant(program: Program, union: TypeId, arm: TypeId): borrow<string, this> {
        return this.get(program, union, arm.position + 2);
    }
}

export function readRecord(program: Program, source: Definitions, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindRecord)) {
        return false;
    }
    const shape = source.record(type);
    if (shape === null || rowCount(shape.parameters) === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(shape.pattern); i += 1) {
        if (!program.types.fieldAccess(shape.pattern, i).read()) {
            return false;
        }
    }
    return true;
}

export function arity(program: Program, source: Definitions, type: TypeId): uint32 {
    if (optionalPayload(program, type) !== null) {
        return 1;
    }
    if (!tagged(program, type) && !program.types.kind(type).same(kindRecord)) {
        return program.types.applied(type) ? program.types.argumentCount(type) : 0;
    }
    const binding = program.types.kind(type).same(kindRecord) ? source.record(type) : source.union(type);
    return binding === null ? 0 : rowCount(binding.parameters);
}

export function argument(program: Program, source: Definitions, type: TypeId, image: TypeId, index: uint32): TypeId {
    if (optionalPayload(program, type) !== null) {
        const payload = optionalPayload(program, image);
        if (payload === null || index !== 0) {
            throw new Error("Missing Rust option payload");
        }
        return payload;
    }
    if (!tagged(program, type) && !program.types.kind(type).same(kindRecord)) {
        return program.types.argument(image, index);
    }
    const binding = program.types.kind(type).same(kindRecord) ? source.record(type) : source.union(type);
    const actual = binding === null ? null : binding.argument(image, index);
    if (actual === null) {
        throw new Error("Missing Rust family argument");
    }
    return actual;
}

// An instance method needs its implementer's type, unlike an operator
// whose domain can also include the native string slice.
function instanceBound(program: Program, type: TypeId): boolean {
    const shape = program.types.at(type).shape;
    if (is<Together>(shape)) {
        for (let i: uint32 = 0; i < shape.terms.count; i += 1) {
            if (instanceBound(program, program.types.argument(shape.terms, i))) {
                return true;
            }
        }
        return false;
    }
    const bound = interfaceOf(program, type);
    if (bound !== null) {
        const role = program.contract(bound.declaration);
        if (role !== null) {
            for (let i: uint32 = 0; i < rowCount(role.members); i += 1) {
                if (rowAt(role.members, i).receiver !== null) {
                    return true;
                }
            }
        }
    }
    return false;
}

function nominalRead(program: Program, term: TypeId): boolean {
    const conditions = program.types.bounds.conditions(term);
    for (let i: uint32 = 0; i < rowCount(conditions); i += 1) {
        if (instanceBound(program, rowAt(conditions, i).predicate)) {
            return true;
        }
    }
    return false;
}

// Each source position has one answer. A concrete substitution cannot change it.
const directRead: uint32 = 0;
const unsizedRead: uint32 = 1;
const associatedRead: uint32 = 2;
const additionalRead: uint32 = 3;

export class ReadHeads {
    private modes: PairIndex;
    private readonly mixed: Parameter;

    constructor(mixed: Parameter) {
        this.modes = new PairIndex();
        this.mixed = mixed;
    }

    record(
        this: mut<ReadHeads>,
        program: Program,
        head: uint32,
        position: uint32,
        term: TypeId,
        stored: boolean,
    ): void {
        const domain = program.types.scalarBases(term);
        const text = ScalarSet.member(kindString);
        const sized = domain !== null && text !== null && !domain.contains(text);
        const mode: uint32 =
            sized || (stored && nominalRead(program, term))
                ? directRead
                : !stored
                  ? unsizedRead
                  : domain !== null
                    ? associatedRead
                    : additionalRead;
        const prior = this.modes.insert(head, position, mode);
        if (prior !== null && prior !== mode) {
            throw new Error("Conflicting read requirements for one declaration position");
        }
    }

    unsized(head: uint32, position: uint32): boolean {
        return (this.modes.lookup(head, position) ?? directRead) === unsizedRead;
    }

    projects(head: uint32, position: uint32): boolean {
        return (this.modes.lookup(head, position) ?? directRead) === associatedRead;
    }

    extra(head: uint32, position: uint32): Parameter | null {
        return (this.modes.lookup(head, position) ?? directRead) === additionalRead ? this.mixed : null;
    }
}

function fieldStores(program: Program, owner: TypeId, term: TypeId): boolean {
    const layout = program.classLayout(owner);
    if (layout === null) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.field(program.at(layout.fields, i));
        const open = field.declared;
        if (open !== null && storesSlot(program, open, field.content.read(), term)) {
            return true;
        }
    }
    return false;
}

// A class can hold the same read in several fields. Locate the position by
// substitution in the declared record, never by comparing actual arguments.
export function classReads(
    program: Program,
    source: Definitions,
    types: IdList<TypeRow>,
    groups: Groups,
    mixed: Parameter,
): ReadHeads {
    let heads = new ReadHeads(mixed);
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = types.at(i);
        if (!program.types.kind(type).same(kindNominal) || !program.types.applied(type)) {
            continue;
        }
        const layout = program.classLayout(type);
        if (layout === null || !groups.type(type).same(type)) {
            continue;
        }
        const subject = classSubject(program, type);
        for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
            const field = program.field(program.at(layout.fields, j));
            const open = field.declared;
            if (open === null || !program.types.kind(open).same(kindRecord)) {
                continue;
            }
            const record = source.record(field.type);
            if (record === null) {
                continue;
            }
            for (let k: uint32 = 0; k < rowCount(record.parameters); k += 1) {
                if (!callbackRead(program, record.pattern, rowAt(record.parameters, k).type)) {
                    continue;
                }
                const term = record.argument(open, k);
                if (term !== null) {
                    const slot = subject.position(program, term);
                    if (slot !== null) {
                        heads.record(program, type.position, slot, term, fieldStores(program, type, term));
                    }
                }
            }
        }
    }
    return move(heads);
}
