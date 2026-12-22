import { Modifier, modifierStatic, modifierPrivate, modifierPublic, modifierReadonly } from "./leaves.js";
import { RoutineRole, routineExternalFunction, routineRequirement, ContractRole, ParameterRole,
    receiverParameterRole, ModuleAction, LinkRole, SequenceRole, sequenceTypeParameters, sequenceImplements } from "./declaration-roles.js";
import type { Children } from "./events.js";
import { ModulePath } from "./production.js";
import { TypeSequence } from "./type-syntax.js";
import { is, type uint32 } from "../platform/core.js";
import { Siblings } from "./children.js";
import { Constructor, Contract, ContractHeader, Decorator, Field, Link, ModuleList, OperatorKey, Parameter,
    Parameters, Routine, RoutineModifiers, TypeAlias } from "./declaration.js";
import type { FunctionModifier } from "./modifier.js";

function modified(parts: Children, slot: uint32, modifier: Modifier): boolean {
    const data = parts.data(slot);
    return is<Modifier>(data) && data.same(modifier);
}

function sequence(parts: Children, slot: uint32, role: SequenceRole): boolean {
    const data = parts.data(slot);
    return is<TypeSequence>(data) && data.role.same(role);
}

function nameSlot(parts: Children): uint32 {
    let slot: uint32 = is<Decorator>(parts.data(0)) ? 1 : 0;
    if (modified(parts, slot, modifierPrivate) || modified(parts, slot, modifierPublic)) slot += 1;
    if (modified(parts, slot, modifierStatic) || modified(parts, slot, modifierReadonly)) slot += 1;
    return slot;
}

function hasReceiver(parts: Children, slot: uint32): boolean {
    const data = parts.data(slot);
    return is<Parameter>(data) && data.role.same(receiverParameterRole);
}

export function routine(form: RoutineRole, parts: Children, exported: boolean, suspension: FunctionModifier | null): Routine {
    const decorator = is<Decorator>(parts.data(0)) ? parts.at(0) : null;
    const restricted = modified(parts, decorator === null ? 0 : 1, modifierPrivate);
    const modifiers = new RoutineModifiers(form, decorator, restricted, suspension, exported);
    const name = nameSlot(parts);
    let start = name + 1;
    const types = sequence(parts, start, sequenceTypeParameters) ? parts.at(start) : null;
    if (types !== null) start += 1;
    const receiver = hasReceiver(parts, start) ? parts.at(start) : null;
    if (receiver !== null) start += 1;
    const body = form.same(routineExternalFunction) || form.same(routineRequirement) ? null : parts.last();
    const result = parts.count - (body === null ? 1 : 2);
    const inputs = new Parameters(types, receiver, new Siblings(start, result - start));
    return new Routine(parts.at(name), inputs, parts.at(result), body, modifiers);
}

export function group(form: ContractRole, parts: Children, exported: boolean): Contract {
    const name = nameSlot(parts);
    const types = sequence(parts, name + 1, sequenceTypeParameters) ? parts.at(name + 1) : null;
    let first = name + (types === null ? 1 : 2);
    const implementations = sequence(parts, first, sequenceImplements) ? parts.at(first) : null;
    if (implementations !== null) first += 1;
    const header = new ContractHeader(parts.at(name), types, implementations);
    return new Contract(form, header, parts.from(first), exported);
}

export function alias(parts: Children, exported: boolean): TypeAlias {
    const types = sequence(parts, 1, sequenceTypeParameters) ? parts.at(1) : null;
    return new TypeAlias(parts.at(0), types, parts.last(), exported);
}

export function field(parts: Children): Field {
    const name = nameSlot(parts);
    const frozen = name > 0 && modified(parts, name - 1, modifierReadonly);
    return new Field(parts.at(name), parts.last(), modified(parts, 0, modifierPrivate), frozen);
}

export function constructorMember(parts: Children): Constructor {
    const name = nameSlot(parts);
    return new Constructor(parts.at(name), new Siblings(name + 1, parts.count - name - 2), parts.last());
}

export function parameter(parts: Children, role: ParameterRole): Parameter {
    return new Parameter(role, parts.at(0), parts.optional(1));
}

export function moduleList(parts: Children, action: ModuleAction): ModuleList {
    const path = is<ModulePath>(parts.data(parts.count - 1)) ? parts.last() : null;
    const links = new Siblings(0, path === null ? parts.count : parts.count - 1);
    return new ModuleList(action, links, path);
}

export function moduleLink(parts: Children, role: LinkRole): Link {
    return new Link(role, parts.at(0), parts.optional(1));
}

export function operatorKey(parts: Children): OperatorKey {
    return new OperatorKey(parts.at(0), parts.at(1));
}

export function decorator(parts: Children): Decorator { return new Decorator(parts.at(0)); }
