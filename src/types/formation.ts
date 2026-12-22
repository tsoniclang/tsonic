import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Library, TransferCapability } from "../names/standard.js";
import { move, Error, is, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { TypeBounds } from "./bounds.js";
import { kindAbsence, kindBoolean, kindError, kindFin, kindFixedArray, kindInterface, kindNever, kindNominal,
    kindStaticValue, kindString, kindUInt32, kindVoid, kindWildcard, type Kind, libraryArity, numeric } from "./domains.js";
import { Environments, type Environment } from "./environments.js";
import { OriginLayouts, ResultBindings, type ResultBinding, type ResultBindingId } from "./origins.js";
import { Sequences } from "./sequences.js";
import { Application, ClassType, ConstructorType, InterfaceType, LibraryType, Primitive, SelfType, Signature,
    StaticValue, TypeRow, UnionType, Variable, Wildcard, sameTypeId, type Input, type ParameterList,
    type PassingMode, type TypeId, type TypeList, type TypeRange } from "./type-rows.js";
import { normalized } from "./unions.js";
import { LiteralValues, Scalar, callable, constantAggregate, constantFin, constantScalar, constantValue,
    thrownError, view, type ConstantValue, type RuntimeValue } from "./value.js";

export class Types {
    bounds: TypeBounds;
    layouts: OriginLayouts;
    readonly literals: LiteralValues;
    private rows: Arena<TypeRow>;
    private sequences: Sequences;
    private environments: Environments | null;
    private bindings: ResultBindings;
    private primitives: TypeList;
    private families: List<Library>;
    private hole: TypeId | null;
    private error: TypeId | null;
    private storageInstances: TypeList;
    private storageHead: uint32;
    private selves: PairIndex;
    private variables: PairIndex;
    private constructors: PairIndex;
    private applications: PairIndex;
    private bitPatterns: PairIndex;
    private constants: PairIndex;
    private signatures: PairIndex;
    private results: PairIndex;
    private classes: PairIndex;
    private interfaces: PairIndex;
    private libraries: PairIndex;
    private unions: PairIndex;

    constructor() {
        this.bounds = new TypeBounds();
        this.layouts = new OriginLayouts();
        this.literals = new LiteralValues();
        this.rows = new Arena<TypeRow>();
        this.sequences = new Sequences();
        this.environments = new Environments();
        this.bindings = new ResultBindings();
        this.primitives = new IdList<TypeRow>();
        this.families = createList<Library>();
        this.hole = null;
        this.error = null;
        this.storageInstances = new IdList<TypeRow>();
        this.storageHead = 0;
        this.selves = new PairIndex();
        this.variables = new PairIndex();
        this.constructors = new PairIndex();
        this.applications = new PairIndex();
        this.bitPatterns = new PairIndex();
        this.constants = new PairIndex();
        this.signatures = new PairIndex();
        this.results = new PairIndex();
        this.classes = new PairIndex();
        this.interfaces = new PairIndex();
        this.libraries = new PairIndex();
        this.unions = new PairIndex();
    }

    count(): uint32 { return this.rows.count(); }
    at(id: TypeId): TypeRow { return this.rows.at(id); }
    kind(id: TypeId): Kind { return this.at(id).kind(); }
    patterned(type: TypeId): boolean { return this.at(type).patterned; }
    open(type: TypeId): boolean { return this.at(type).open; }

    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId {
        const index = this.count();
        const known = this.selves.insert(contract.position, 0, index);
        if (known !== null) return new Id<TypeRow>(known);
        return this.rows.add(new TypeRow(new SelfType(contract), true, false));
    }

    selfOwner(id: TypeId): DeclarationId {
        const shape = this.at(id).shape;
        if (!is<SelfType>(shape)) throw new Error("Expected interface self");
        return shape.owner;
    }

    private signature(id: TypeId): Signature {
        const shape = this.at(id).shape;
        if (!is<Signature>(shape)) throw new Error("Expected callable type");
        return shape;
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

    hasMutableInput(id: TypeId): boolean { return this.signature(id).passing.hasMutable; }

    hasNonReadInput(id: TypeId): boolean {
        const passing = this.signature(id).passing;
        return passing.hasMutable || passing.hasOwned;
    }

    input(id: TypeId, position: uint32): Input { return this.sequences.input(this.signature(id), position); }
    parameterAccess(id: TypeId, position: uint32): PassingMode { return this.input(id, position).access; }
    parameterType(id: TypeId, position: uint32): TypeId { return this.input(id, position).type; }

    // The primitive vocabulary and library families are small and closed.
    // Their order of first appearance affects neither equality nor their meaning.
    private knownPrimitive(kind: Kind): TypeId | null {
        for (let position: uint32 = 0; position < this.primitives.count(); position += 1) {
            const id = this.primitives.at(position);
            if (this.kind(id).same(kind)) return id;
        }
        return null;
    }

    private family(this: mut<Types>, kind: Library): uint32 {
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
        const id = this.rows.add(new TypeRow(new Primitive(kind), false, false));
        this.primitives.append(id);
        return id;
    }

    staticDomain(term: TypeId): TypeId | null {
        const shape = this.at(term).shape;
        if (is<Variable>(shape)) return this.bounds.binderDomain(shape.declaration, shape.position);
        return is<StaticValue>(shape) ? shape.domain : null;
    }

    staticValue(term: TypeId): Scalar {
        const shape = this.at(term).shape;
        if (!is<StaticValue>(shape)) throw new Error("Not a closed static argument");
        const domain = numeric(this.kind(shape.domain));
        return domain === null ? Scalar.logical(shape.bits.low === 1) : Scalar.number(domain, shape.bits);
    }

    constant(this: mut<Types>, value: Scalar): TypeId {
        if (!value.kind.numeric() && !value.kind.same(kindBoolean)) throw new Error("Invalid static scalar");
        const domain = this.primitive(value.kind);
        const next = this.bitPatterns.count();
        const key = value.kind.same(kindBoolean) ? value.bits.low
            : this.bitPatterns.insert(value.bits.low, value.bits.high, next) ?? next;
        const index = this.count();
        const prior = this.constants.insert(domain.position, key, index);
        if (prior !== null) return new Id<TypeRow>(prior);
        return this.rows.add(new TypeRow(new StaticValue(domain, value.bits), false, false));
    }

    wildcard(this: mut<Types>): TypeId {
        if (this.hole === null) this.hole = this.rows.add(new TypeRow(new Wildcard(), false, true));
        return this.hole;
    }

    constructorArity(type: TypeId): uint32 {
        const shape = this.at(type).shape;
        if (is<Variable>(shape)) return this.bounds.binderArity(shape.declaration, shape.position);
        return is<ConstructorType>(shape) ? shape.arity : 0;
    }

    constructorType(this: mut<Types>, owner: DeclarationId, arity: uint32, template: TypeId): TypeId {
        const index = this.count();
        const prior = this.constructors.insert(owner.position, arity, index);
        if (prior !== null) return new Id<TypeRow>(prior);
        return this.rows.add(new TypeRow(new ConstructorType(owner, arity, template), false, false));
    }

    constructorInfo(type: TypeId): ConstructorType {
        const shape = this.at(type).shape;
        if (!is<ConstructorType>(shape)) throw new Error("Expected a type constructor");
        return shape;
    }

    application(this: mut<Types>, head: TypeId, argumentsList: TypeList): TypeId {
        if (!is<Variable>(this.at(head).shape) || argumentsList.count() === 0
            || this.constructorArity(head) !== argumentsList.count()) throw new Error("Invalid abstract application");
        const domain = this.internSequence(argumentsList);
        const index = this.count();
        const known = this.applications.insert(head.position, domain, index);
        if (known !== null) return new Id<TypeRow>(known);
        const range = this.sequences.retain(this.rows, domain, argumentsList);
        return this.rows.add(new TypeRow(new Application(head, range), true, range.patterned));
    }

    applicationHead(type: TypeId): TypeId {
        const shape = this.at(type).shape;
        if (!is<Application>(shape)) throw new Error("Expected an abstract application");
        return shape.head;
    }

    parameter(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        const index = this.count();
        const known = this.variables.insert(declaration.position, position, index);
        if (known !== null) return new Id<TypeRow>(known);
        return this.rows.add(new TypeRow(new Variable(declaration, position), true, false));
    }

    variable(id: TypeId): Variable {
        const shape = this.at(id).shape;
        if (!is<Variable>(shape)) throw new Error("Expected a type variable");
        return shape;
    }

    internSequence(this: mut<Types>, items: TypeList): uint32 { return this.sequences.intern(items); }

    sequence(items: Environment | null, receiver: TypeId | null): uint32 | null {
        const prefix: uint32 = items === null ? 0 : items.domain;
        return receiver === null ? prefix : this.sequences.lookup(prefix, receiver);
    }

    extendSequence(this: mut<Types>, prefix: uint32, type: TypeId): uint32 {
        this.at(type);
        return this.sequences.extend(prefix, type);
    }

    receiverEnvironment(this: mut<Types>, receiver: TypeId): Environment {
        if (this.environments === null) throw new Error("Closed substitutions");
        const owner = this.nominalOwner(receiver);
        const range = this.actuals(receiver);
        const prior = this.environments.lookup(owner, range.domain, null);
        if (prior !== null) return prior;
        return this.environments.add(owner, range.domain, null, range);
    }

    environment(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList, self: TypeId | null): Environment {
        const domain = this.internSequence(argumentsList);
        const key = self === null ? domain : this.extendSequence(domain, self);
        if (this.environments === null) throw new Error("Closed substitutions");
        const prior = this.environments.lookup(owner, key, self);
        if (prior !== null) return prior;
        const range = this.sequences.retain(this.rows, domain, argumentsList);
        return this.environments.add(owner, key, self, range);
    }

    substitutionArgument(environment: Environment, position: uint32): TypeId {
        return this.sequences.argument(environment.actuals, position);
    }

    closeEnvironments(this: mut<Types>): void { this.environments = null; }

    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId {
        const output = this.at(result);
        const referents = parameters.types();
        const domain = this.sequences.intern(referents);
        const inputs = this.sequences.inputs(domain, parameters);
        const next = this.results.count();
        const pair = this.results.insert(result.position, binding.position, next) ?? next;
        const index = this.count();
        const known = this.signatures.insert(inputs, pair, index);
        if (known !== null) return new Id<TypeRow>(known);
        const range = this.sequences.retain(this.rows, domain, referents);
        const signature = new Signature(range, this.sequences.passing(parameters), result, binding);
        return this.rows.add(new TypeRow(signature, range.open || output.open, range.patterned || output.patterned));
    }

    errorType(this: mut<Types>): TypeId {
        if (this.error !== null) return this.error;
        const type = this.library(kindError, new IdList<TypeRow>());
        this.error = type;
        return type;
    }

    library(this: mut<Types>, kind: Kind, actuals: TypeList): TypeId {
        const family = kind.subject;
        if (!is<Library>(family)) throw new Error("Expected a library type");
        const width = libraryArity(kind);
        if (actuals.count() !== width) throw new Error("Wrong library arity");
        if (kind.same(kindFixedArray) || kind.same(kindFin)) {
            const extent = actuals.at(width - 1);
            if (!this.kind(extent).same(kindWildcard) && !sameTypeId(this.staticDomain(extent), this.primitive(kindUInt32))) {
                throw new Error("Wrong collection extent");
            }
        }
        const domain = this.sequences.intern(actuals);
        const key = this.family(family);
        const index = this.count();
        const prior = this.libraries.insert(key, domain, index);
        if (prior !== null) return new Id<TypeRow>(prior);
        const range = this.sequences.retain(this.rows, domain, actuals);
        return this.rows.add(new TypeRow(new LibraryType(family, range), range.open, range.patterned));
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
        const shape = this.at(type).shape;
        if (is<ConstructorType>(shape)) return true;
        return is<StaticValue>(shape) && this.kind(shape.domain).same(kindUInt32) && shape.bits.low === 0;
    }

    private specialized(range: TypeRange): boolean {
        if (range.patterned) return false;
        for (let slot: uint32 = 0; slot < range.count; slot += 1) {
            if (this.projectsStorage(this.sequences.argument(range, slot))) return true;
        }
        return false;
    }

    nominal(this: mut<Types>, declaration: DeclarationId, actuals: TypeList, kind: Kind): TypeId {
        if (!kind.same(kindNominal) && !kind.same(kindInterface)) throw new Error("Expected nominal type");
        const domain = this.sequences.intern(actuals);
        const position = this.count();
        const known = kind.same(kindNominal) ? this.classes.insert(declaration.position, domain, position)
            : this.interfaces.insert(declaration.position, domain, position);
        if (known !== null) return new Id<TypeRow>(known);
        const range = this.sequences.retain(this.rows, domain, actuals);
        if (kind.same(kindInterface)) {
            return this.rows.add(new TypeRow(new InterfaceType(declaration, range), range.open, range.patterned));
        }
        const fixed = this.specialized(range);
        const type = this.rows.add(new TypeRow(new ClassType(declaration, range, fixed), range.open, range.patterned));
        if (fixed) this.storageInstances.append(type);
        return type;
    }

    specializedStorage(type: TypeId): boolean {
        const shape = this.at(type).shape;
        return is<ClassType>(shape) && shape.fixed;
    }

    // Processing one closed class can discover another.
    nextStorageInstance(this: mut<Types>): TypeId | null {
        if (this.storageInstances.count() === 0) return null;
        const type = this.storageInstances.at(this.storageHead);
        this.storageHead += 1;
        if (this.storageHead === this.storageInstances.count()) {
            this.storageHead = 0;
            this.storageInstances.clear();
        }
        return type;
    }

    nominalCapability(id: TypeId): TransferCapability {
        return this.bounds.nominal(this.nominalOwner(id));
    }

    nominalOwner(id: TypeId): DeclarationId {
        const shape = this.at(id).shape;
        if (is<ClassType>(shape)) return shape.declaration;
        if (is<InterfaceType>(shape)) return shape.declaration;
        throw new Error("Expected a nominal type");
    }

    private actuals(id: TypeId): TypeRange {
        const shape = this.at(id).shape;
        if (is<ClassType>(shape)) return shape.actuals;
        if (is<InterfaceType>(shape)) return shape.actuals;
        if (is<LibraryType>(shape)) return shape.actuals;
        if (is<Application>(shape)) return shape.actuals;
        throw new Error("Expected an application");
    }

    argumentCount(id: TypeId): uint32 { return this.actuals(id).count; }

    argument(id: TypeId | TypeRange, position: uint32): TypeId {
        const range = is<TypeRange>(id) ? id : this.actuals(id);
        return this.sequences.argument(range, position);
    }

    private alternatives(id: TypeId): TypeRange {
        const shape = this.at(id).shape;
        if (!is<UnionType>(shape)) throw new Error("Expected a union");
        return shape.alternatives;
    }

    alternativeCount(id: TypeId): uint32 { return this.alternatives(id).count; }

    alternative(id: TypeId, position: uint32): TypeId {
        return this.sequences.argument(this.alternatives(id), position);
    }

    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null {
        const unique = normalized(this.rows, this.sequences, members, reports, span);
        return unique === null ? null : this.sortedUnion(unique);
    }

    joinCases(this: mut<Types>, storage: TypeId, first: TypeId, second: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
        if (first.position === storage.position || second.position === storage.position) return storage;
        if (first.position === second.position) return first;
        let inputs = new IdList<TypeRow>();
        inputs.append(first);
        inputs.append(second);
        return this.union(inputs, reports, site);
    }

    sortedUnion(this: mut<Types>, unique: TypeList): TypeId {
        if (unique.count() === 0) return this.primitive(kindNever);
        if (unique.count() === 1) return unique.at(0);
        const domain = this.sequences.intern(unique);
        const index = this.count();
        const known = this.unions.insert(domain, unique.count(), index);
        if (known !== null) return new Id<TypeRow>(known);
        const range = this.sequences.retain(this.rows, domain, unique);
        return this.rows.add(new TypeRow(new UnionType(range), range.open, range.patterned));
    }
}

export { ParameterList } from "./type-rows.js";
