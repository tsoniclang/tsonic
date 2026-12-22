import { kindAbsence, kindApplication, kindBoolean, kindCallable, kindError, kindFin, kindFixedArray,
    kindInterface, kindNever, kindNominal, kindSelf, kindStaticValue, kindString, kindTypeConstructor,
    kindUInt32, kindUnion, kindVariable, kindVoid, kindWildcard, type Kind, libraryArity } from "./domains.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { OriginLayouts } from "./origin-projection.js";
import { chargeAlternatives, chargeOrdering } from "../diagnostics/dimensions.js";
import { type ResultBinding, type ResultBindingId, ResultBindings } from "./origins.js";
import { LiteralValues, callable, constantAggregate, constantFin, constantScalar, constantValue, thrownError,
    type ConstantValue, type RuntimeValue, type Scalar, view } from "./value.js";
import { type TransferCapability } from "../names/standard.js";
import { type DeclarationId } from "../names/declaration.js";
import { sameTypeId, type TypeId, type TypeDomain } from "../base/ids.js";
import type { Reports } from "../diagnostics/reports.js";
import { nextMergeWidth, OrderedPositions } from "../base/order.js";
import type { Span } from "../source/span.js";
import { move, Error, invalidRange, isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { TypeBounds } from "./bounds.js";
import { type TypeList, type PassingMode, mutablePassing, decodeMode, type ParameterList, TypeRange,
    Signature, Variable, TypeRow, Nominal, ConstructorType, Application, StaticValue, Environment,
    Environments } from "./type-rows.js";

export class Types {
    bounds: TypeBounds;
    layouts: OriginLayouts;
    private environments: Environments | null;
    private rows: List<TypeRow>;
    private selfOwners: List<DeclarationId>;
    private callables: List<Signature>;
    private values: List<StaticValue>;
    private parameters: List<Variable>;
    private heads: List<ConstructorType>;
    private applied: List<Application>;
    private instances: List<Nominal>;
    private ranges: List<TypeRange>;
    private hole: TypeId | null;
    private primitives: TypeList;
    private families: List<Kind>;
    private variables: PairIndex;
    private constructors: PairIndex;
    private applications: PairIndex;
    private bitPatterns: PairIndex;
    private constants: PairIndex;
    private prefixes: PairIndex;
    private signatures: PairIndex;
    private results: PairIndex;
    private bindings: ResultBindings;
    private modePrefixes: PairIndex;
    private callInputs: PairIndex;
    private modes: Uint32Vector;
    private nominals: PairIndex;
    private libraries: PairIndex;
    private error: TypeId | null;
    private storageInstances: TypeList | null;
    private storageHead: uint32;
    private unions: PairIndex;
    private slots: TypeList;
    readonly literals: LiteralValues;

    constructor() {
        this.bounds = new TypeBounds();
        this.literals = new LiteralValues();
        this.environments = new Environments();
        this.rows = createList<TypeRow>();
        this.selfOwners = createList<DeclarationId>();
        this.callables = createList<Signature>();
        this.values = createList<StaticValue>();
        this.parameters = createList<Variable>();
        this.heads = createList<ConstructorType>();
        this.applied = createList<Application>();
        this.instances = createList<Nominal>();
        this.ranges = createList<TypeRange>();
        this.hole = null;
        this.variables = new PairIndex();
        this.constructors = new PairIndex();
        this.applications = new PairIndex();
        this.bitPatterns = new PairIndex();
        this.constants = new PairIndex();
        this.prefixes = new PairIndex();
        this.signatures = new PairIndex();
        this.results = new PairIndex();
        this.bindings = new ResultBindings();
        this.layouts = new OriginLayouts();
        this.modePrefixes = new PairIndex();
        this.callInputs = new PairIndex();
        this.modes = new Uint32Vector(0xffff_ffff);
        this.nominals = new PairIndex();
        this.libraries = new PairIndex();
        this.error = null;
        this.storageInstances = null;
        this.storageHead = 0;
        this.unions = new PairIndex();
        this.slots = new IdList<TypeDomain>();
        this.primitives = new IdList<TypeDomain>();
        this.families = createList<Kind>();
    }

    count(): uint32 { return rowCount(this.rows); }
    kind(id: TypeId): Kind { return rowAt(this.rows, id.position).kind; }

    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId {
        const type = new Id<TypeDomain>(rowCount(this.rows));
        appendRow(this.rows, new TypeRow(kindSelf, rowCount(this.selfOwners)));
        appendRow(this.selfOwners, contract);
        return type;
    }

    selfOwner(id: TypeId): DeclarationId {
        const self = rowAt(this.rows, id.position);
        if (!self.kind.same(kindSelf)) throw new Error("Expected interface self");
        return rowAt(this.selfOwners, self.position);
    }

    private signature(id: owned<TypeId>): borrow<Signature> {
        const row = rowAt(this.rows, id.position);
        if (!row.kind.same(kindCallable)) throw new Error("Expected callable type");
        return rowAt(this.callables, row.position);
    }

    resultBindingId(id: TypeId): ResultBindingId { return this.signature(id).binding; }
    resultBinding(id: owned<TypeId>): borrow<ResultBinding> { return this.binding(this.resultBindingId(id)); }

    binding(id: owned<ResultBindingId>): borrow<ResultBinding> { return this.bindings.at(id); }
    ownedBinding(): ResultBindingId { return this.bindings.owned; }

    internBinding(this: mut<Types>, binding: owned<ResultBinding>): ResultBindingId {
        return this.bindings.intern(move(binding));
    }
    resultType(id: TypeId): TypeId { return this.signature(id).result; }
    domain(id: TypeId): uint32 { return this.signature(id).inputs.domain; }
    parameterCount(id: TypeId): uint32 { return this.signature(id).inputs.count; }

    hasMutableInput(id: TypeId): boolean { return (this.signature(id).accessMask & mutablePassing.index()) !== 0; }
    hasNonReadInput(id: TypeId): boolean { return this.signature(id).accessMask !== 0; }

    parameterAccess(id: TypeId, position: uint32): PassingMode {
        const signature = this.signature(id);
        if (!isUint32(position) || position >= signature.inputs.count) invalidRange("Invalid parameter position");
        return decodeMode(this.modes.at(signature.accessStart + position));
    }

    parameterType(id: TypeId, position: uint32): TypeId {
        const signature = this.signature(id).inputs;
        if (!isUint32(position) || position >= signature.count) invalidRange("Invalid parameter position");
        return this.slots.at(signature.start + position);
    }

    // The primitive vocabulary and library families are small and closed.
    // Their order of first appearance affects neither equality nor their meaning.
    private knownPrimitive(kind: Kind): TypeId | null {
        for (let position: uint32 = 0; position < this.primitives.count(); position += 1) {
            const id = this.primitives.at(position);
            if (this.kind(id).same(kind)) return id;
        }
        return null;
    }

    private family(this: mut<Types>, kind: Kind): uint32 {
        const count = rowCount(this.families);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (rowAt(this.families, position).same(kind)) return position;
        }
        appendRow(this.families, kind);
        return count;
    }

    valueType(value: RuntimeValue): TypeId {
        const constant = constantValue(value);
        if (constant !== null) return this.constantType(constant);
        const fn = callable(value);
        if (fn !== null) return fn.type;
        const contract = view(value);
        return contract === null ? thrownError(value).type : contract.type;
    }

    constantType(value: ConstantValue): TypeId {
        const product = constantAggregate(value);
        if (product !== null) return product.type;
        const bounded = constantFin(value);
        if (bounded !== null) return bounded.type;
        const scalar = constantScalar(value);
        const kind = scalar === null ? kindString : scalar.kind;
        const id = this.knownPrimitive(kind);
        if (id === null) throw new Error("Missing constant domain");
        return id;
    }

    primitive(this: mut<Types>, kind: Kind): TypeId {
        if (!kind.numeric() && !kind.same(kindBoolean) && !kind.same(kindString) && !kind.same(kindAbsence)
            && !kind.same(kindVoid) && !kind.same(kindNever)) throw new Error("Expected primitive");
        const known = this.knownPrimitive(kind);
        if (known !== null) return known;
        const id = new Id<TypeDomain>(this.count());
        appendRow(this.rows, new TypeRow(kind, this.primitives.count()));
        this.primitives.append(id);
        return id;
    }

    staticDomain(term: TypeId): TypeId | null {
        const row = rowAt(this.rows, term.position);
        if (row.kind.same(kindVariable)) {
            const variable = rowAt(this.parameters, row.position);
            return this.bounds.binderDomain(variable.declaration, variable.position);
        }
        return row.kind.same(kindStaticValue) ? rowAt(this.values, row.position).domain : null;
    }

    staticValue(term: TypeId): Scalar {
        const row = rowAt(this.rows, term.position);
        if (!row.kind.same(kindStaticValue)) throw new Error("Not a closed static argument");
        return rowAt(this.values, row.position).value;
    }

    constant(this: mut<Types>, value: Scalar): TypeId {
        if (!value.kind.numeric() && !value.kind.same(kindBoolean)) throw new Error("Invalid static scalar");
        const domain = this.primitive(value.kind);
        const next = this.bitPatterns.count();
        const key = value.kind.same(kindBoolean) ? value.bits.low
            : this.bitPatterns.insert(value.bits.low, value.bits.high, next) ?? next;
        const index = this.count();
        const prior = this.constants.insert(domain.position, key, index);
        if (prior !== null) return new Id<TypeDomain>(prior);
        appendRow(this.rows, new TypeRow(kindStaticValue, rowCount(this.values)));
        appendRow(this.values, new StaticValue(domain, value));
        return new Id<TypeDomain>(index);
    }

    wildcard(this: mut<Types>): TypeId {
        if (this.hole === null) {
            this.hole = new Id<TypeDomain>(this.count());
            appendRow(this.rows, new TypeRow(kindWildcard, 0));
        }
        return this.hole;
    }

    patterned(type: TypeId): boolean {
        if (this.hole === null) return false;
        const row = rowAt(this.rows, type.position);
        if (row.kind.same(kindWildcard)) return true;
        if (row.kind.same(kindCallable)) return rowAt(this.callables, row.position).patterned;
        if (row.kind.same(kindUnion)) return rowAt(this.ranges, row.position).patterned;
        const argumentsList = this.argumentsOf(row);
        return argumentsList !== null && argumentsList.patterned;
    }

    open(type: TypeId): boolean {
        const row = rowAt(this.rows, type.position);
        if (row.kind.same(kindVariable) || row.kind.same(kindApplication) || row.kind.same(kindSelf)) return true;
        if (row.kind.same(kindCallable)) return rowAt(this.callables, row.position).open;
        if (row.kind.same(kindUnion)) return rowAt(this.ranges, row.position).open;
        const argumentsList = this.argumentsOf(row);
        return argumentsList !== null && argumentsList.open;
    }

    constructorArity(type: TypeId): uint32 {
        const row = rowAt(this.rows, type.position);
        if (row.kind.same(kindVariable)) {
            const variable = rowAt(this.parameters, row.position);
            return this.bounds.binderArity(variable.declaration, variable.position);
        }
        return row.kind.same(kindTypeConstructor) ? rowAt(this.heads, row.position).arity : 0;
    }

    constructorType(this: mut<Types>, owner: DeclarationId, arity: uint32, template: TypeId): TypeId {
        const next = this.count();
        const known = this.constructors.insert(owner.position, 0, next);
        if (known !== null) return new Id<TypeDomain>(known);
        appendRow(this.rows, new TypeRow(kindTypeConstructor, rowCount(this.heads)));
        appendRow(this.heads, new ConstructorType(owner, arity, template));
        return new Id<TypeDomain>(next);
    }

    constructorInfo(type: TypeId): ConstructorType {
        const row = rowAt(this.rows, type.position);
        if (!row.kind.same(kindTypeConstructor)) throw new Error("Expected a type constructor");
        return rowAt(this.heads, row.position);
    }

    application(this: mut<Types>, head: TypeId, argumentsList: TypeList): TypeId {
        if (!this.kind(head).same(kindVariable) || argumentsList.count() === 0
            || this.constructorArity(head) !== argumentsList.count()) throw new Error("Invalid abstract application");
        const domain = this.internSequence(argumentsList);
        const next = this.count();
        const known = this.applications.insert(head.position, domain, next);
        if (known !== null) return new Id<TypeDomain>(known);
        const range = this.retain(domain, argumentsList);
        appendRow(this.rows, new TypeRow(kindApplication, rowCount(this.applied)));
        appendRow(this.applied, new Application(head, range));
        return new Id<TypeDomain>(next);
    }

    applicationHead(type: TypeId): TypeId {
        const row = rowAt(this.rows, type.position);
        if (!row.kind.same(kindApplication)) throw new Error("Expected an abstract application");
        return rowAt(this.applied, row.position).head;
    }

    parameter(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        const index = this.count();
        const known = this.variables.insert(declaration.position, position, index);
        if (known !== null) return new Id<TypeDomain>(known);
        appendRow(this.rows, new TypeRow(kindVariable, rowCount(this.parameters)));
        appendRow(this.parameters, new Variable(declaration, position));
        return new Id<TypeDomain>(index);
    }

    variable(id: TypeId): Variable {
        const variable = rowAt(this.rows, id.position);
        if (!variable.kind.same(kindVariable)) throw new Error("Expected a type variable");
        return rowAt(this.parameters, variable.position);
    }

    internSequence(this: mut<Types>, items: TypeList): uint32 {
        let prefix: uint32 = 0;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            prefix = this.extendSequence(prefix, items.at(position));
        }
        return prefix;
    }

    sequence(items: Environment | null, receiver: TypeId | null): uint32 | null {
        const prefix: uint32 = items === null ? 0 : items.domain;
        return receiver === null ? prefix : this.prefixes.lookup(prefix, receiver.position);
    }

    extendSequence(this: mut<Types>, prefix: uint32, type: TypeId): uint32 {
        this.kind(type);
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, type.position, next) ?? next;
    }

    receiverEnvironment(this: mut<Types>, receiver: TypeId): Environment {
        if (this.environments === null) throw new Error("Closed substitutions");
        const owner = this.nominalOwner(receiver);
        const range = this.actuals(receiver);
        const next = rowCount(this.environments.rows);
        const prior = this.environments.ordinary.insert(owner.position, range.domain, next);
        if (prior !== null) return rowAt(this.environments.rows, prior);
        const environment = new Environment(next, range.domain, owner, null, range.start, range.count);
        appendRow(this.environments.rows, environment);
        return environment;
    }

    environment(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList, self: TypeId | null): Environment {
        const domain = this.internSequence(argumentsList);
        const key = self === null ? domain : this.extendSequence(domain, self);
        if (this.environments === null) throw new Error("Closed substitutions");
        const next = rowCount(this.environments.rows);
        const prior = self === null ? this.environments.ordinary.insert(owner.position, key, next)
            : this.environments.claims.insert(owner.position, key, next);
        if (prior !== null) return rowAt(this.environments.rows, prior);
        const start = this.slots.count();
        for (let slot: uint32 = 0; slot < argumentsList.count(); slot += 1) this.slots.append(argumentsList.at(slot));
        const environment = new Environment(next, domain, owner, self, start, argumentsList.count());
        appendRow(this.environments.rows, environment);
        return environment;
    }

    substitutionArgument(environment: Environment, position: uint32): TypeId {
        if (!isUint32(position) || position >= environment.count) invalidRange("Invalid substitution argument");
        return this.slots.at(environment.start + position);
    }

    closeEnvironments(this: mut<Types>): void { this.environments = null; }

    private retain(this: mut<Types>, domain: uint32, items: TypeList): TypeRange {
        const start = this.slots.count();
        let open = false;
        let patterned = false;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            const item = items.at(position);
            this.slots.append(item);
            if (!open) open = this.open(item);
            if (!patterned) patterned = this.patterned(item);
        }
        return new TypeRange(domain, start, items.count(), open, patterned);
    }

    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId {
        this.kind(result);
        const referents = parameters.types();
        const domain = this.internSequence(referents);
        let prefix: uint32 = 0;
        let mask: uint32 = 0;
        for (let slot: uint32 = 0; slot < referents.count(); slot += 1) {
            const mode = parameters.access(slot).index();
            if (mode === 0) continue;
            mask |= mode;
            const next = this.modePrefixes.count() + 1;
            const position = this.modePrefixes.insert(prefix, slot, next) ?? next;
            const step = this.modePrefixes.count() + 1;
            prefix = this.modePrefixes.insert(position, mode, step) ?? step;
        }
        const next = this.callInputs.count();
        const inputs = this.callInputs.insert(domain, prefix, next) ?? next;
        const index = this.count();
        const position = this.results.count();
        const output = this.results.insert(result.position, binding.index(), position) ?? position;
        const known = this.signatures.insert(inputs, output, index);
        if (known !== null) return new Id<TypeDomain>(known);
        const start = this.modes.count();
        for (let slot: uint32 = 0; slot < referents.count(); slot += 1) {
            this.modes.append(parameters.access(slot).index());
        }
        const range = this.retain(domain, referents);
        const open = this.open(result);
        const patterned = this.patterned(result);
        appendRow(this.rows, new TypeRow(kindCallable, rowCount(this.callables)));
        appendRow(this.callables, new Signature(range, start, mask, result, binding, open, patterned));
        return new Id<TypeDomain>(index);
    }

    errorType(this: mut<Types>): TypeId {
        if (this.error !== null) return this.error;
        const type = this.library(kindError, new IdList<TypeDomain>());
        this.error = type;
        return type;
    }

    library(this: mut<Types>, kind: Kind, actuals: TypeList): TypeId {
        const width = libraryArity(kind);
        if (actuals.count() !== width) throw new Error("Wrong library arity");
        if (kind.same(kindFixedArray) || kind.same(kindFin)) {
            const extent = actuals.at(width - 1);
            if (!this.kind(extent).same(kindWildcard) && !sameTypeId(this.staticDomain(extent), this.primitive(kindUInt32))) {
                throw new Error("Wrong collection extent");
            }
        }
        const domain = this.internSequence(actuals);
        const index = this.count();
        const family = this.family(kind);
        const prior = this.libraries.insert(family, domain, index);
        if (prior !== null) return new Id<TypeDomain>(prior);
        const range = this.retain(domain, actuals);
        appendRow(this.rows, new TypeRow(kind, rowCount(this.ranges)));
        appendRow(this.ranges, range);
        return new Id<TypeDomain>(index);
    }

    extent(type: TypeId): TypeId {
        const kind = this.kind(type);
        if (!kind.same(kindFixedArray) && !kind.same(kindFin)) throw new Error("Not a collection");
        return this.argument(type, kind.same(kindFixedArray) ? 1 : 0);
    }

    emptyExtent(term: TypeId): boolean {
        const size = this.size(term);
        return size !== null && size === 0;
    }

    size(term: TypeId): uint32 | null {
        if (!this.kind(term).same(kindStaticValue)) return null;
        const value = this.staticValue(term);
        if (!value.kind.same(kindUInt32)) throw new Error("Not an extent");
        return value.bits.low;
    }

    projectsStorage(type: TypeId): boolean {
        const row = rowAt(this.rows, type.position);
        if (row.kind.same(kindTypeConstructor)) return true;
        if (!row.kind.same(kindStaticValue)) return false;
        const value = rowAt(this.values, row.position).value;
        return value.kind.same(kindUInt32) && value.bits.low === 0;
    }

    nominal(this: mut<Types>, declaration: DeclarationId, actuals: TypeList, kind: Kind): TypeId {
        if (!kind.same(kindNominal) && !kind.same(kindInterface)) throw new Error("Expected nominal type");
        const domain = this.internSequence(actuals);
        const index = this.count();
        const known = this.nominals.insert(declaration.position, domain, index);
        if (known !== null) return new Id<TypeDomain>(known);
        const type = new Id<TypeDomain>(index);
        const range = this.retain(domain, actuals);
        let fixed = false;
        if (kind.same(kindNominal) && !range.patterned && (this.constructors.count() !== 0 || this.bounds.hasStaticParameters())) {
            for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
                if (this.projectsStorage(actuals.at(slot))) {
                    fixed = true;
                    if (this.storageInstances === null) this.storageInstances = new IdList<TypeDomain>();
                    this.storageInstances.append(type);
                    break;
                }
            }
        }
        appendRow(this.rows, new TypeRow(kind, rowCount(this.instances)));
        appendRow(this.instances, new Nominal(declaration, range, fixed));
        return type;
    }

    specializedStorage(type: TypeId): boolean { return this.instance(type).fixed; }

    // Closing an instance can enqueue others. Return only the ID, in discovery order.
    nextStorageInstance(this: mut<Types>): TypeId | null {
        if (this.storageInstances === null) return null;
        if (this.storageInstances.count() === 0) {
            this.storageInstances = null;
            return null;
        }
        const instance = this.storageInstances.at(this.storageHead);
        this.storageHead += 1;
        if (this.storageHead === this.storageInstances.count()) {
            this.storageHead = 0;
            this.storageInstances.clear();
        }
        return instance;
    }

    private instance(id: owned<TypeId>): borrow<Nominal> {
        const row = rowAt(this.rows, id.position);
        if (!row.kind.same(kindNominal) && !row.kind.same(kindInterface)) throw new Error("Expected nominal type");
        return rowAt(this.instances, row.position);
    }

    nominalCapability(id: TypeId): TransferCapability {
        return this.bounds.nominal(this.nominalOwner(id));
    }

    nominalOwner(id: TypeId): DeclarationId { return this.instance(id).declaration; }

    private argumentsOf(row: TypeRow): TypeRange | null {
        if (row.kind.same(kindInterface) || row.kind.same(kindNominal)) return rowAt(this.instances, row.position).actuals;
        if (row.kind.same(kindApplication)) return rowAt(this.applied, row.position).actuals;
        if (row.kind.library()) return rowAt(this.ranges, row.position);
        return null;
    }

    private actuals(id: TypeId): TypeRange {
        const range = this.argumentsOf(rowAt(this.rows, id.position));
        if (range === null) throw new Error("Expected an application");
        return range;
    }

    argumentCount(id: TypeId): uint32 { return this.actuals(id).count; }

    argument(id: TypeId, position: uint32): TypeId {
        const actuals = this.actuals(id);
        if (!isUint32(position) || position >= actuals.count) invalidRange("Invalid type argument");
        return this.slots.at(actuals.start + position);
    }

    private alternatives(id: TypeId): TypeRange {
        const row = rowAt(this.rows, id.position);
        if (!row.kind.same(kindUnion)) throw new Error("Expected union type");
        return rowAt(this.ranges, row.position);
    }

    alternativeCount(id: TypeId): uint32 { return this.alternatives(id).count; }

    alternative(id: TypeId, position: uint32): TypeId {
        const arms = this.alternatives(id);
        if (!isUint32(position) || position >= arms.count) invalidRange("Invalid alternative");
        return this.slots.at(arms.start + position);
    }

    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null {
        if (reports.stopped()) return null;
        if (members.count() < 2) throw new Error("Expected at least two union members");
        if (!reports.admitWork(chargeAlternatives, members.count(), span)) return null;
        let flat = new IdList<TypeDomain>();
        for (let position: uint32 = 0; position < members.count(); position += 1) {
            const type = members.at(position);
            const kind = this.kind(type);
            if (kind.same(kindVoid)) throw new Error("Void is not a value type");
            if (kind.same(kindUnion)) {
                const arms = this.alternatives(type);
                if (!reports.admitWork(chargeAlternatives, arms.count, span)) return null;
                for (let index: uint32 = 0; index < arms.count; index += 1) {
                    flat.append(this.slots.at(arms.start + index));
                }
            } else if (!kind.same(kindNever)) flat.append(type);
        }
        if (flat.count() === 0) return this.primitive(kindNever);
        const count = flat.count();
        let width: uint32 = 1;
        while (width < count) {
            if (!reports.admitWork(chargeOrdering, count, span)) return null;
            width = nextMergeWidth(width, count);
        }
        const order = new OrderedPositions(flat.count(), (left, right) => {
            const first = flat.at(left).position;
            const second = flat.at(right).position;
            if (first === second) return 0;
            return first < second ? -1 : 1;
        });
        let unique = new IdList<TypeDomain>();
        for (let index: uint32 = 0; index < order.count(); index += 1) {
            const type = flat.at(order.at(index));
            if (index === 0 || type.position !== unique.at(unique.count() - 1).position) unique.append(type);
        }
        return this.sortedUnion(unique);
    }

    joinCases(this: mut<Types>, storage: TypeId, first: TypeId, second: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
        if (first.position === storage.position || second.position === storage.position) return storage;
        if (first.position === second.position) return first;
        let inputs = new IdList<TypeDomain>();
        inputs.append(first);
        inputs.append(second);
        return this.union(inputs, reports, site);
    }

    sortedUnion(this: mut<Types>, unique: TypeList): TypeId {
        if (unique.count() === 0) return this.primitive(kindNever);
        if (unique.count() === 1) return unique.at(0);
        const domain = this.internSequence(unique);
        const index = this.count();
        const known = this.unions.insert(domain, unique.count(), index);
        if (known !== null) return new Id<TypeDomain>(known);
        const range = this.retain(domain, unique);
        appendRow(this.rows, new TypeRow(kindUnion, rowCount(this.ranges)));
        appendRow(this.ranges, range);
        return new Id<TypeDomain>(index);
    }
}

export { ParameterList } from "./type-rows.js";
