import type { NumericKind, TransferCapability } from "../model/core.js";
import { type DeclarationId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { nextMergeWidth, orderedPositions } from "../model/order.js";
import type { Span } from "../model/span.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";

export type PrimitiveKind = NumericKind | "Void" | "Boolean" | "String" | "Never" | "Absence";
export type TypeKind = PrimitiveKind | "TypeConstructor" | "Application" | "Self" | "Nominal" | "Callable" | "Union" | "Variable";

export function numeric(kind: TypeKind): NumericKind | null {
    switch (kind) {
        case "Void":
        case "Boolean":
        case "String":
        case "Never":
        case "Absence":
        case "Nominal":
        case "Application":
        case "TypeConstructor":
        case "Self":
        case "Variable":
        case "Callable":
        case "Union": return null;
        default: return kind;
    }
}

export class TypeList {
    private slots = new Uint32Vector(0xffff_ffff);

    clear(this: mut<TypeList>): void { this.slots.clear(); }
    append(this: mut<TypeList>, type: TypeId): void { this.slots.append(type.index()); }
    count(): uint32 { return this.slots.count(); }
    at(position: uint32): TypeId { return new TypeId(this.slots.at(position)); }
}

export type ArgumentAccess = "ReadArgument" | "MutArgument";

export class ParameterList {
    readonly types = new TypeList();
    private modes = new Uint32Vector(0xffff_ffff);

    clear(this: mut<ParameterList>): void {
        this.types.clear();
        this.modes.clear();
    }

    append(this: mut<ParameterList>, type: TypeId, access: ArgumentAccess): void {
        this.types.append(type);
        this.modes.append(access === "ReadArgument" ? 0 : 1);
    }

    access(position: uint32): ArgumentAccess {
        return this.modes.at(position) === 0 ? "ReadArgument" : "MutArgument";
    }
}

export class Partition {
    readonly matched: TypeId;
    readonly remaining: TypeId;

    constructor(matched: TypeId, remaining: TypeId) {
        this.matched = matched;
        this.remaining = remaining;
    }
}

class TypeRange {
    readonly domain: uint32;
    readonly start: uint32;
    readonly count: uint32;

    readonly open: boolean;

    constructor(domain: uint32, start: uint32, count: uint32, open: boolean) {
        this.open = open;
        this.domain = domain;
        this.start = start;
        this.count = count;
    }
}

class Signature {
    readonly kind: "Callable" = "Callable";
    readonly inputs: TypeRange;
    readonly accessStart: uint32;
    readonly hasMutable: boolean;
    readonly result: TypeId;

    readonly open: boolean;

    constructor(inputs: TypeRange, accessStart: uint32, hasMutable: boolean, result: TypeId, openResult: boolean) {
        this.open = inputs.open || openResult;
        this.hasMutable = hasMutable;
        this.accessStart = accessStart;
        this.inputs = inputs;
        this.result = result;
    }
}

export class Variable {
    readonly kind: "Variable" = "Variable";
    readonly declaration: DeclarationId;
    readonly position: uint32;

    constructor(declaration: DeclarationId, position: uint32) {
        this.declaration = declaration;
        this.position = position;
    }
}

class Primitive {
    readonly kind: PrimitiveKind;
    constructor(kind: PrimitiveKind) { this.kind = kind; }
}

class Union {
    readonly kind: "Union" = "Union";
    readonly alternatives: TypeRange;
    constructor(alternatives: TypeRange) { this.alternatives = alternatives; }
}

class Nominal {
    readonly kind: "Nominal" = "Nominal";
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    readonly fixed: boolean;

    constructor(declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        this.fixed = fixed;
        this.declaration = declaration;
        this.actuals = actuals;
    }
}

class ConstructorType {
    readonly kind: "TypeConstructor" = "TypeConstructor";
    readonly declaration: DeclarationId;
    readonly arity: uint32;
    readonly template: TypeId;

    constructor(declaration: DeclarationId, arity: uint32, template: TypeId) {
        this.declaration = declaration;
        this.arity = arity;
        this.template = template;
    }
}

class Application {
    readonly kind: "Application" = "Application";
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        this.head = head;
        this.actuals = actuals;
    }
}

class Self {
    readonly kind: "Self" = "Self";
    readonly contract: DeclarationId;

    constructor(contract: DeclarationId) { this.contract = contract; }
}

type TypeRow = Application | ConstructorType | Self | Primitive | Signature | Variable | Union | Nominal;

export class Types {
    private rows = new List<TypeRow>();
    private primitives = new List<TypeId>();
    private variables = new PairIndex();
    private constructors = new PairIndex();
    private applications = new PairIndex();
    private kinds = new PairIndex();
    private prefixes = new PairIndex();
    private signatures = new PairIndex();
    private modePrefixes = new PairIndex();
    private callInputs = new PairIndex();
    private modes = new Uint32Vector(0xffff_ffff);
    private classes = new PairIndex();
    private fixedConstructors = new TypeList();
    private copyRights = new PairIndex();
    private unions = new PairIndex();
    private slots = new TypeList();

    count(): uint32 { return this.rows.count(); }
    kind(id: TypeId): TypeKind { return this.rows.at(id.index()).kind; }

    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId {
        const type = new TypeId(this.rows.count());
        this.rows.append(new Self(contract));
        return type;
    }

    selfOwner(id: TypeId): DeclarationId {
        const self = this.rows.at(id.index());
        if (self.kind !== "Self") throw new Error("Expected interface self");
        return self.contract;
    }

    private signature(id: TypeId): Signature {
        const row = this.rows.at(id.index());
        if (row.kind !== "Callable") throw new Error("Expected callable type");
        return row;
    }

    resultType(id: TypeId): TypeId { return this.signature(id).result; }
    domain(id: TypeId): uint32 { return this.signature(id).inputs.domain; }
    parameterCount(id: TypeId): uint32 { return this.signature(id).inputs.count; }

    hasMutableInput(id: TypeId): boolean { return this.signature(id).hasMutable; }

    parameterAccess(id: TypeId, position: uint32): ArgumentAccess {
        const signature = this.signature(id);
        if (!isUint32(position) || position >= signature.inputs.count) throw new RangeError("Invalid parameter position");
        return this.modes.at(signature.accessStart + position) === 0 ? "ReadArgument" : "MutArgument";
    }

    parameterType(id: TypeId, position: uint32): TypeId {
        const signature = this.signature(id).inputs;
        if (!isUint32(position) || position >= signature.count) throw new RangeError("Invalid parameter position");
        return this.slots.at(signature.start + position);
    }

    primitive(this: mut<Types>, kind: PrimitiveKind): TypeId {
        for (let position: uint32 = 0; position < this.primitives.count(); position += 1) {
            const primitive = this.primitives.at(position);
            if (this.kind(primitive) === kind) return primitive;
        }
        const id = new TypeId(this.count());
        this.rows.append(new Primitive(kind));
        this.primitives.append(id);
        return id;
    }

    declareKind(this: mut<Types>, owner: DeclarationId, position: uint32, arity: uint32): void {
        if (arity === 0 || this.kinds.insert(owner.index(), position, arity) !== null) throw new Error("Invalid kind binder");
    }

    binderArity(owner: DeclarationId, position: uint32): uint32 {
        return this.kinds.lookup(owner.index(), position) ?? 0;
    }

    open(type: TypeId): boolean {
        const row = this.rows.at(type.index());
        switch (row.kind) {
            case "Variable":
            case "Application":
            case "Self": return true;
            case "Nominal": return row.actuals.open;
            case "Callable": return row.open;
            case "Union": return row.alternatives.open;
            default: return false;
        }
    }

    constructorArity(type: TypeId): uint32 {
        const row = this.rows.at(type.index());
        if (row.kind === "Variable") return this.binderArity(row.declaration, row.position);
        return row.kind === "TypeConstructor" ? row.arity : 0;
    }

    constructorType(this: mut<Types>, owner: DeclarationId, arity: uint32, template: TypeId): TypeId {
        const next = this.count();
        const known = this.constructors.insert(owner.index(), 0, next);
        if (known !== null) return new TypeId(known);
        this.rows.append(new ConstructorType(owner, arity, template));
        return new TypeId(next);
    }

    constructorInfo(type: TypeId): ConstructorType {
        const row = this.rows.at(type.index());
        if (row.kind !== "TypeConstructor") throw new Error("Expected a type constructor");
        return row;
    }

    application(this: mut<Types>, head: TypeId, argumentsList: TypeList): TypeId {
        if (this.kind(head) !== "Variable" || argumentsList.count() === 0
            || this.constructorArity(head) !== argumentsList.count()) throw new Error("Invalid abstract application");
        const domain = this.internSequence(argumentsList);
        const next = this.count();
        const known = this.applications.insert(head.index(), domain, next);
        if (known !== null) return new TypeId(known);
        this.rows.append(new Application(head, this.retain(domain, argumentsList)));
        return new TypeId(next);
    }

    applicationHead(type: TypeId): TypeId {
        const row = this.rows.at(type.index());
        if (row.kind !== "Application") throw new Error("Expected an abstract application");
        return row.head;
    }

    parameter(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        const index = this.count();
        const known = this.variables.insert(declaration.index(), position, index);
        if (known !== null) return new TypeId(known);
        this.rows.append(new Variable(declaration, position));
        return new TypeId(index);
    }

    variable(id: TypeId): Variable {
        const variable = this.rows.at(id.index());
        if (variable.kind !== "Variable") throw new Error("Expected a type variable");
        return variable;
    }

    internSequence(this: mut<Types>, items: TypeList): uint32 {
        let prefix: uint32 = 0;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            prefix = this.extendSequence(prefix, items.at(position));
        }
        return prefix;
    }

    extendSequence(this: mut<Types>, prefix: uint32, type: TypeId): uint32 {
        this.kind(type);
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, type.index(), next) ?? next;
    }

    private retain(this: mut<Types>, domain: uint32, items: TypeList): TypeRange {
        const start = this.slots.count();
        let open = false;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            const item = items.at(position);
            this.slots.append(item);
            if (!open) open = this.open(item);
        }
        return new TypeRange(domain, start, items.count(), open);
    }

    callable(this: mut<Types>, parameters: ParameterList, result: TypeId): TypeId {
        this.kind(result);
        const domain = this.internSequence(parameters.types);
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < parameters.types.count(); slot += 1) {
            if (parameters.access(slot) === "ReadArgument") continue;
            const next = this.modePrefixes.count() + 1;
            prefix = this.modePrefixes.insert(prefix, slot, next) ?? next;
        }
        const next = this.callInputs.count();
        const inputs = this.callInputs.insert(domain, prefix, next) ?? next;
        const index = this.count();
        const known = this.signatures.insert(inputs, result.index(), index);
        if (known !== null) return new TypeId(known);
        const start = this.modes.count();
        for (let slot: uint32 = 0; slot < parameters.types.count(); slot += 1) {
            this.modes.append(parameters.access(slot) === "ReadArgument" ? 0 : 1);
        }
        this.rows.append(new Signature(this.retain(domain, parameters.types), start, prefix !== 0, result, this.open(result)));
        return new TypeId(index);
    }

    nominal(this: mut<Types>, declaration: DeclarationId, actuals: TypeList): TypeId {
        const domain = this.internSequence(actuals);
        const index = this.count();
        const known = this.classes.insert(declaration.index(), domain, index);
        if (known !== null) return new TypeId(known);
        const type = new TypeId(index);
        let fixed = false;
        if (this.constructors.count() !== 0) {
            for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
                if (this.kind(actuals.at(slot)) === "TypeConstructor") {
                    fixed = true;
                    this.fixedConstructors.append(type);
                    break;
                }
            }
        }
        this.rows.append(new Nominal(declaration, this.retain(domain, actuals), fixed));
        return type;
    }

    fixesConstructor(type: TypeId): boolean { return this.instance(type).fixed; }

    takeFixedConstructors(this: mut<Types>): TypeList {
        const pending = this.fixedConstructors;
        this.fixedConstructors = new TypeList();
        return pending;
    }

    private instance(id: TypeId): Nominal {
        const row = this.rows.at(id.index());
        if (row.kind !== "Nominal") throw new Error("Expected nominal type");
        return row;
    }

    declareCopy(this: mut<Types>, owner: DeclarationId, capability: "Copyable" | "ImplicitlyCopyable"): void {
        if (this.copyRights.insert(owner.index(), 0, capability === "Copyable" ? 1 : 2) !== null) {
            throw new Error("Duplicate copy capability");
        }
    }

    nominalCapability(id: TypeId): TransferCapability {
        const claim = this.copyRights.lookup(this.nominalOwner(id).index(), 0);
        return claim === null ? "Movable" : claim === 1 ? "Copyable" : "ImplicitlyCopyable";
    }

    nominalOwner(id: TypeId): DeclarationId { return this.instance(id).declaration; }

    private actuals(id: TypeId): TypeRange {
        const row = this.rows.at(id.index());
        if (row.kind !== "Nominal" && row.kind !== "Application") throw new Error("Expected an application");
        return row.actuals;
    }

    argumentCount(id: TypeId): uint32 { return this.actuals(id).count; }

    argument(id: TypeId, position: uint32): TypeId {
        const actuals = this.actuals(id);
        if (!isUint32(position) || position >= actuals.count) throw new RangeError("Invalid type argument");
        return this.slots.at(actuals.start + position);
    }

    private alternatives(id: TypeId): TypeRange {
        const row = this.rows.at(id.index());
        if (row.kind !== "Union") throw new Error("Expected union type");
        return row.alternatives;
    }

    alternativeCount(id: TypeId): uint32 { return this.alternatives(id).count; }

    alternative(id: TypeId, position: uint32): TypeId {
        const arms = this.alternatives(id);
        if (!isUint32(position) || position >= arms.count) throw new RangeError("Invalid alternative");
        return this.slots.at(arms.start + position);
    }

    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null {
        if (reports.stopped()) return null;
        if (members.count() < 2) throw new Error("Expected at least two union members");
        if (!reports.admitWork("alternatives", members.count(), span)) return null;
        const flat = new TypeList();
        for (let position: uint32 = 0; position < members.count(); position += 1) {
            const type = members.at(position);
            const kind = this.kind(type);
            if (kind === "Void") throw new Error("Void is not a value type");
            if (kind === "Union") {
                const arms = this.alternatives(type);
                if (!reports.admitWork("alternatives", arms.count, span)) return null;
                for (let index: uint32 = 0; index < arms.count; index += 1) {
                    flat.append(this.slots.at(arms.start + index));
                }
            } else if (kind !== "Never") flat.append(type);
        }
        if (flat.count() === 0) return this.primitive("Never");
        const count = flat.count();
        let width: uint32 = 1;
        while (width < count) {
            if (!reports.admitWork("ordering", count, span)) return null;
            width = nextMergeWidth(width, count);
        }
        const order = orderedPositions(flat.count(), (left, right) => {
            const first = flat.at(left).index();
            const second = flat.at(right).index();
            if (first === second) return 0;
            return first < second ? -1 : 1;
        });
        const unique = new TypeList();
        for (let index: uint32 = 0; index < order.count(); index += 1) {
            const type = flat.at(order.at(index));
            if (index === 0 || type.index() !== unique.at(unique.count() - 1).index()) unique.append(type);
        }
        return this.sortedUnion(unique);
    }

    private absence(this: mut<Types>, source: TypeId, empty: TypeId, reports: mut<Reports>, site: Span): Partition | null {
        const union = this.kind(source) === "Union";
        const count = union ? this.alternativeCount(source) : 1;
        if (union && !reports.admitWork("relation", count, site)) return null;
        const kept = new TypeList();
        let possible = false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const type = union ? this.alternative(source, slot) : source;
            const kind = this.kind(type);
            if (kind === "Absence" || kind === "Variable" || kind === "Application") possible = true;
            if (kind !== "Absence") kept.append(type);
        }
        return new Partition(possible ? this.primitive("Absence") : empty, kept.count() === count ? source : this.sortedUnion(kept));
    }

    joinCases(this: mut<Types>, storage: TypeId, first: TypeId, second: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
        if (first.index() === storage.index() || second.index() === storage.index()) return storage;
        if (first.index() === second.index()) return first;
        const inputs = new TypeList();
        inputs.append(first);
        inputs.append(second);
        return this.union(inputs, reports, site);
    }

    partition(this: mut<Types>, source: TypeId, pattern: TypeId, reports: mut<Reports>, site: Span): Partition | null {
        const empty = this.primitive("Never");
        if (source.index() === pattern.index()) return new Partition(source, empty);
        if (this.kind(source) === "Never" || this.kind(pattern) === "Never") return new Partition(empty, source);
        if (this.kind(pattern) === "Absence") return this.absence(source, empty, reports, site);
        const alternatives = this.kind(source) === "Union";
        const patterns = this.kind(pattern) === "Union";
        const width = alternatives ? this.alternativeCount(source) : 1;
        const count = patterns ? this.alternativeCount(pattern) : 1;
        if (!reports.admitWork("relation", width, site) || !reports.admitWork("relation", count, site)) return null;
        const matched = new TypeList();
        const remaining = new TypeList();
        const openPattern = this.open(pattern);
        let next: uint32 = 0;
        let exact: uint32 = 0;
        let openInput = false;
        for (let slot: uint32 = 0; slot < width; slot += 1) {
            const input = alternatives ? this.alternative(source, slot) : source;
            while (next < count && (patterns ? this.alternative(pattern, next) : pattern).index() < input.index()) next += 1;
            if (next < count && (patterns ? this.alternative(pattern, next) : pattern).index() === input.index()) {
                matched.append(input);
                exact += 1;
                continue;
            }
            remaining.append(input);
            if (this.open(input)) openInput = true;
            if (openPattern || this.open(input)) matched.append(input);
        }
        const positive = exact === count || (openInput && !openPattern) ? pattern : this.sortedUnion(matched);
        return new Partition(positive, this.sortedUnion(remaining));
    }

    private sortedUnion(this: mut<Types>, unique: TypeList): TypeId {
        if (unique.count() === 0) return this.primitive("Never");
        if (unique.count() === 1) return unique.at(0);
        const domain = this.internSequence(unique);
        const index = this.count();
        const known = this.unions.insert(domain, unique.count(), index);
        if (known !== null) return new TypeId(known);
        this.rows.append(new Union(this.retain(domain, unique)));
        return new TypeId(index);
    }
}
