// What a class of a library is: its category, and whether its values can be compared or go to other threads.
import { StaticInput } from "../../types/formation/bounds.js";
import { scalarChoices } from "../../types/formation/scalar-choices.js";
import { supportsPlain } from "../../types/relations/relations.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueEXTERNAL01, issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { ThreadCapability } from "../../names/declarations/standard.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import {
    Category,
    categoryHandle,
    categoryOwner,
    categoryValue,
    Crossing,
    DeviceFact,
    Equality,
    HiddenStorage,
    Identity,
    NativeError,
    ofClass,
    Released,
    RuntimeRole,
    subjectType,
    roleGpuAt,
    rolePointer,
    roleSimdPacked,
} from "../../source/facts.js";
import { DeviceClass } from "../../source/external.js";
import type { Item } from "../../source/items.js";
import { Constructor, Contract, Field } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { externalClass } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    kindAbsence,
    kindArray,
    kindBoolean,
    kindNominal,
    kindString,
    kindUInt32,
    kindUnion,
    kindVariable,
    numeric,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { children, Signature, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { Annotations } from "./type-syntax.js";

export class ClassRule implements ImplicitlyCopyable {
    readonly category: Category;
    // Every copy names the same object, so two of them can be compared.
    readonly identity: boolean;
    readonly equality: boolean;
    // The platform cannot release a value, so somebody has to give it to an operation that takes it.
    readonly finish: boolean;

    readonly device: DeviceClass | null;
    readonly runtime: RuntimeRole | null;

    readonly nativeError: boolean;

    constructor(category: Category, facts: Stated) {
        this.runtime = facts.runtime;
        this.device = facts.device ? new DeviceClass(facts.encoded, facts.feature) : null;
        this.category = category;
        this.identity = facts.identity;
        this.equality = facts.equality;
        this.finish = facts.release !== null && facts.release.finish;
        this.nativeError = facts.nativeError;
    }

    // One name for something of the platform, or a copy of all of it.
    handle(): boolean {
        return this.category.same(categoryHandle);
    }
    copied(): boolean {
        return this.category.same(categoryHandle) || this.category.same(categoryValue);
    }
}

// Nothing is stated about a file for all targets that is not in force.
function stated(syntax: Syntax, node: NodeId): boolean {
    return !syntax.outlined(node) && externalClass(syntax.production(node));
}

// What is stated about the class as a whole.
class Stated {
    nativeError: boolean;
    runtime: RuntimeRole | null;
    feature: string | null;
    device: boolean;
    encoded: boolean;
    category: Category | null;
    identity: boolean;
    equality: boolean;
    release: Released | null;

    constructor(item: Item) {
        this.nativeError = false;
        this.runtime = null;
        this.feature = null;
        this.device = false;
        this.encoded = false;
        this.category = null;
        this.identity = false;
        this.equality = false;
        this.release = null;
        for (let position: uint32 = 0; position < item.count(); position += 1) {
            const fact = item.at(position).fact;
            if (is<DeviceFact>(fact)) {
                if (fact.name === "device") {
                    this.device = fact.value === "yes";
                }
                if (fact.name === "deviceFeature") {
                    this.feature = fact.value;
                }
                if (fact.name === "encoded") {
                    this.encoded = fact.value === "yes";
                }
            } else if (is<NativeError>(fact)) {
                this.nativeError = true;
            } else if (is<RuntimeRole>(fact)) {
                this.runtime = fact;
            } else if (is<Category>(fact)) {
                this.category = fact;
            } else if (is<Identity>(fact)) {
                this.identity = fact.possible;
            } else if (is<Equality>(fact)) {
                this.equality = fact.possible;
            } else if (is<Released>(fact)) {
                this.release = fact;
            }
        }
    }
}

export function itemOf(syntax: Syntax, node: NodeId): uint32 | null {
    return syntax.items.placed(node.position);
}

// Null for a class of the program, and for one without a category.
export function ruleOf(bindings: Bindings, owner: DeclarationId): ClassRule | null {
    const syntax: borrow<Syntax> = bindings.syntax();
    const node = bindings.definition(owner);
    if (!stated(syntax, node)) {
        return null;
    }
    const position = itemOf(syntax, node);
    if (position === null) {
        return null;
    }
    const facts = new Stated(syntax.items.at(position));
    const category = facts.category;
    if (category === null) {
        return null;
    }
    return new ClassRule(category, facts);
}

function classFacts(item: Item, count: uint32): boolean {
    for (let slot: uint32 = 0; slot < item.count(); slot += 1) {
        const row = item.at(slot);
        const fact = row.fact;
        if (is<DeviceFact>(fact)) {
            if (!fact.forType()) {
                return false;
            }
        } else if (is<RuntimeRole>(fact)) {
            if (!fact.type) {
                return false;
            }
        } else if (row.subject.same(subjectType)) {
            // Hidden storage is checked with the visible fields after annotation.
            if (!is<HiddenStorage>(fact) && row.position >= count) {
                return false;
            }
        } else if (!ofClass(fact)) {
            return false;
        }
    }
    return true;
}

function withoutConstructor(syntax: Syntax, node: NodeId): boolean {
    const form = syntax.production(node);
    if (!is<Contract>(form)) {
        return false;
    }
    for (let i: uint32 = 0; i < form.members.count; i += 1) {
        if (is<Constructor>(syntax.production(syntax.child(node, form.members.first + i)))) {
            return false;
        }
    }
    return true;
}

// The statements about the class and its head agree. Its members have rules of their own.
export function checkClass(
    bindings: Bindings,
    owner: DeclarationId,
    types: Types,
    type: TypeId,
    reports: mut<Reports>,
): boolean {
    const syntax: borrow<Syntax> = bindings.syntax();
    const node = bindings.definition(owner);
    if (!stated(syntax, node)) {
        return true;
    }
    const position = itemOf(syntax, node);
    const site = syntax.span(node);
    if (position === null) {
        return reports.report(Finding.plain(issueEXTERNAL01, site, null));
    }
    const item = syntax.items.at(position);
    if (!reports.admitWork(chargeHeaders, item.count(), site)) {
        return false;
    }
    let fits = true;
    const count = typeParameterCount(syntax, node);
    if (!classFacts(item, count)) {
        fits = false;
    }
    const facts = new Stated(item);
    const category = facts.category;
    if (
        facts.nativeError &&
        (!syntax.fileOf(node).parsed.unit().described() ||
            facts.device ||
            facts.runtime !== null ||
            (facts.release !== null && facts.release.finish))
    ) {
        fits = false;
    }
    if ((facts.encoded || facts.feature !== null) && !facts.device) {
        fits = false;
    }
    if (category === null) {
        fits = false;
    } else {
        if (types.bounds.plainClass(owner)) {
            const reader = syntax.fileOf(node).parsed.unit().described();
            if (!category.same(categoryValue) || (!facts.device && !reader) || facts.encoded) {
                fits = false;
            }
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const parameter = types.parameterAt(owner, slot);
                if (
                    parameter === null ||
                    (types.staticDomain(parameter) === null && !supportsPlain(types, parameter, reports, site))
                ) {
                    fits = false;
                }
            }
        }
        const grant = types.nominalCapability(type);
        const owned = category.same(categoryOwner);
        const handle = category.same(categoryHandle);
        const key = facts.runtime;
        if (roleGpuAt.same(key)) {
            if (
                count !== 0 ||
                !category.same(categoryValue) ||
                !facts.device ||
                facts.encoded ||
                bindings.fieldCount(owner) !== 6 ||
                !withoutConstructor(syntax, node)
            ) {
                fits = false;
            }
        } else if (rolePointer.same(key)) {
            for (let i: uint32 = 0; i < item.count(); i += 1) {
                const fact = item.at(i).fact;
                if (is<Crossing>(fact) && (fact.possible ?? true)) {
                    fits = false;
                }
            }
            if (
                count !== 1 ||
                !handle ||
                !facts.identity ||
                !supportsPlain(types, types.argument(type, 0), reports, site) ||
                bindings.fieldCount(owner) !== 0 ||
                facts.device
            ) {
                fits = false;
            }
        } else if (roleSimdPacked.same(key)) {
            const input = types.bounds.domain(owner, 1);
            const extent = is<StaticInput>(input) ? input.domain : null;
            const element = types.parameterAt(owner, 0);
            const choices = element === null ? null : scalarChoices(types, element);
            if (
                count !== 2 ||
                !category.same(categoryValue) ||
                !types.bounds.plainClass(owner) ||
                !facts.device ||
                facts.encoded ||
                bindings.fieldCount(owner) !== 0 ||
                facts.equality ||
                choices === null ||
                !choices.numeric() ||
                extent === null ||
                !types.kind(extent).same(kindUInt32)
            ) {
                fits = false;
            }
        }
        if ((grant !== null && grant.implicit()) === owned || (facts.release !== null) !== owned) {
            fits = false;
        }
        if (handle ? bindings.fieldCount(owner) !== 0 : facts.identity) {
            fits = false;
        }
        if (facts.equality && !category.same(categoryValue)) {
            fits = false;
        }
    }
    return fits || reports.report(Finding.plain(issueEXTERNAL02, site, null));
}

// Scalar values, handles, external values and their unions. Crossing checks functions separately.
export function plain(bindings: Bindings, types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    if (kind.same(kindUnion)) {
        for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
            if (!plain(bindings, types, types.alternative(type, arm))) {
                return false;
            }
        }
        return true;
    }
    if (kind.same(kindNominal)) {
        const rule = ruleOf(bindings, types.nominalOwner(type));
        return rule !== null && rule.copied();
    }
    return numeric(kind) !== null || kind.same(kindBoolean) || kind.same(kindString) || kind.same(kindAbsence);
}

// The type parameters of the class that stand in this type.
function used(types: Types, field: TypeId, owner: DeclarationId, found: mut<PairIndex>): void {
    let pending = new IdList<TypeRow>();
    pending.append(field);
    while (pending.count() !== 0) {
        const type = pending.pop();
        const shape = types.at(type).shape;
        if (types.kind(type).same(kindVariable)) {
            const variable = types.variable(type);
            if (variable.declaration.same(owner)) {
                found.insert(variable.position, 0, 0);
            }
        }
        if (is<Signature>(shape)) {
            pending.append(shape.result);
        }
        const parts = children(shape);
        if (parts === null) {
            continue;
        }
        for (let slot: uint32 = 0; slot < parts.count; slot += 1) {
            pending.append(types.argument(parts, slot));
        }
    }
}

// A readonly device field may promise equality across a group. A native type cannot mark a writable field this way.
export function uniformField(syntax: Syntax, node: NodeId): boolean {
    const field = syntax.production(node);
    if (!is<Field>(field) || !field.frozen) {
        return false;
    }
    const place = itemOf(syntax, node);
    if (place === null) {
        return false;
    }
    const item = syntax.items.at(place);
    if (item.count() !== 1) {
        return false;
    }
    const fact = item.at(0).fact;
    return is<DeviceFact>(fact) && fact.name === "deviceRole" && fact.value === "uniform";
}

// A source value embedded by value has both an independently checked layout and an implicit copy.
// The platform copies the complete inline array. Check its storage once per dimension.
export function fieldElement(types: Types, field: TypeId): TypeId {
    let element = field;
    while (types.kind(element).same(kindArray)) {
        element = types.argument(element, 0);
    }
    return element;
}

// Only a native record may contain a raw address as plain storage.
export function addressField(bindings: Bindings, types: Types, element: TypeId): boolean {
    let address = element;
    if (types.kind(element).same(kindUnion)) {
        if (types.alternativeCount(element) !== 2) {
            return false;
        }
        const first = types.alternative(element, 0);
        const second = types.alternative(element, 1);
        if (types.kind(first).same(kindAbsence)) {
            address = second;
        } else if (types.kind(second).same(kindAbsence)) {
            address = first;
        } else {
            return false;
        }
    }
    if (!types.kind(address).same(kindNominal)) {
        return false;
    }
    const rule = ruleOf(bindings, types.nominalOwner(address));
    return rule !== null && rolePointer.same(rule.runtime);
}

function copiedField(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindNominal)) {
        return false;
    }
    const grant = types.nominalCapability(type);
    return grant !== null && grant.implicit() && types.bounds.plainClass(types.nominalOwner(type));
}

function storage(bindings: Bindings, types: mut<Types>, owner: DeclarationId, found: PairIndex): boolean {
    const syntax: borrow<Syntax> = bindings.syntax();
    const node = bindings.definition(owner);
    const place = itemOf(syntax, node);
    if (place === null) {
        return false;
    }
    const item = syntax.items.at(place);
    const count = typeParameterCount(syntax, node);
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!is<HiddenStorage>(row.fact)) {
            continue;
        }
        const slot = row.position;
        if (slot >= count || is<StaticInput>(types.bounds.domain(owner, slot)) || found.lookup(slot, 0) !== null) {
            return false;
        }
        if (!types.bounds.declareStorage(owner, slot, row.fact)) {
            return false;
        }
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (is<StaticInput>(types.bounds.domain(owner, slot)) || found.lookup(slot, 0) !== null) {
            continue;
        }
        if (types.bounds.storage(owner, slot) === null) {
            return false;
        }
    }
    return true;
}

// A copy of a value is made field by field, so each field has to be one that the platform can
// copy too. Account for every remaining argument through the description.
function checkFields(
    bindings: Bindings,
    types: mut<Types>,
    annotations: Annotations,
    owner: DeclarationId,
    reports: mut<Reports>,
): boolean {
    const rule = ruleOf(bindings, owner);
    if (rule === null) {
        return true;
    }
    const syntax: borrow<Syntax> = bindings.syntax();
    const name = syntax.span(bindings.nameNode(owner));
    let found = new PairIndex();
    for (let at: uint32 = 0; at < bindings.fieldCount(owner); at += 1) {
        const node = bindings.definition(bindings.fieldAt(owner, at));
        const type = annotations.get(node);
        if (type === null) {
            return true;
        }
        used(types, type, owner, found);
        const place = itemOf(syntax, node);
        const said: uint32 = place === null ? 0 : syntax.items.at(place).count();
        const element = fieldElement(types, type);
        const variable = types.kind(element).same(kindVariable) && types.variable(element).declaration.same(owner);
        if (said === 0 || (rule.device !== null && uniformField(syntax, node))) {
            if (!rule.copied() || variable || plain(bindings, types, element) || copiedField(types, element)) {
                continue;
            }
        }
        if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(node), name))) {
            return false;
        }
    }
    return (
        storage(bindings, types, owner, found) ||
        reports.report(Finding.plain(issueEXTERNAL02, syntax.span(bindings.definition(owner)), null))
    );
}

export function checkContents(
    bindings: Bindings,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): boolean {
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        if (!checkFields(bindings, types, annotations, id, reports)) {
            return false;
        }
    }
    return true;
}

// Whether a value of the class can go to another thread, or be read there. Null if what it has decides, as for a class of the program.
export function crosses(syntax: Syntax, node: NodeId, capability: ThreadCapability): boolean | null {
    if (!stated(syntax, node)) {
        return null;
    }
    const position = itemOf(syntax, node);
    if (position === null) {
        return false;
    }
    const item = syntax.items.at(position);
    for (let slot: uint32 = 0; slot < item.count(); slot += 1) {
        const fact = item.at(slot).fact;
        if (is<Crossing>(fact) && fact.sends === capability.send) {
            return fact.possible;
        }
    }
    return false;
}
