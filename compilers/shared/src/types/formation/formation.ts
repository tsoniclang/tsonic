import type { HiddenStorage, NativeSlots } from "../../source/facts.js";
import { BitIndex } from "../../base/identity/bit-index.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NumericDomain, ThreadCapability, TransferCapability } from "../../names/declarations/standard.js";
import { move, Error, is, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { TypeBounds } from "./bounds.js";
import {
    kindChar,
    kindAbsence,
    kindBoolean,
    kindArray,
    kindInterface,
    kindNever,
    kindNominal,
    kindStaticValue,
    kindString,
    kindSlice,
    kindUnsafeCell,
    kindWord,
    kindUInt32,
    kindVoid,
    kindWildcard,
    type Kind,
    numeric,
    kindUnion,
} from "../domains/domains.js";
import { Carrier, carrierKind } from "../rows/carrier.js";
import { Calculations, Environments, type Environment } from "../rows/environments.js";
import { ScalarSet } from "../builtins/open-numbers.js";
import {
    OriginLayouts,
    ResultBindings,
    type ResultBinding,
    type ResultBindingId,
    type ResultMode,
} from "../rows/origins.js";
import { type FieldNames, type RecordFields, Records } from "../rows/records.js";
import { Sequences } from "../rows/sequences.js";
import { nameRow, type RecordNames, recordPosition, type StepId } from "../domains/steps.js";
import {
    Application,
    ClassType,
    ConstructorType,
    InterfaceType,
    LibraryType,
    Primitive,
    RecordType,
    SelfType,
    Signature,
    StaticCalculation,
    StaticValue,
    TypeRow,
    Contracts,
    UnionType,
    Variable,
    Wildcard,
    sameTypeId,
    type Input,
    type ParameterList,
    type PassingMode,
    type Type,
    type TypeId,
    type TypeList,
    type TypeRange,
} from "../rows/type-rows.js";
import { admitOrdering, normalized } from "../rows/unions.js";
import { Scalar } from "../domains/value.js";
import { QuotedArguments } from "./quotations.js";

export class Types {
    bounds: TypeBounds;
    layouts: OriginLayouts;
    // The arrows that calls give to `ast` parameters.
    quoted: QuotedArguments;
    private rows: Arena<TypeRow>;
    private sequences: Sequences;
    private environments: Environments;
    private bindings: ResultBindings;
    private primitives: TypeList;
    private hole: TypeId | null;
    private storageInstances: TypeList;
    private storageHead: uint32;
    private selves: PairIndex;
    private variables: PairIndex;
    private questions: PairIndex;
    private constructors: PairIndex;
    private applications: PairIndex;
    private bitPatterns: BitIndex;
    private constants: PairIndex;
    calculations: Calculations;
    private qualified: Contracts;
    private signatures: PairIndex;
    private results: PairIndex;
    private classes: PairIndex;
    private interfaces: PairIndex;
    private libraries: PairIndex;
    private unions: PairIndex;
    private records: Records;
    private recordTypes: PairIndex;

    constructor() {
        this.bounds = new TypeBounds();
        this.layouts = new OriginLayouts();
        this.quoted = new QuotedArguments();
        this.rows = new Arena<TypeRow>();
        this.sequences = new Sequences();
        this.environments = new Environments();
        this.bindings = new ResultBindings();
        this.primitives = new IdList<TypeRow>();
        this.hole = null;
        this.storageInstances = new IdList<TypeRow>();
        this.storageHead = 0;
        this.selves = new PairIndex();
        this.variables = new PairIndex();
        this.questions = new PairIndex();
        this.constructors = new PairIndex();
        this.applications = new PairIndex();
        this.bitPatterns = new BitIndex();
        this.constants = new PairIndex();
        this.calculations = new Calculations();
        this.qualified = new Contracts();
        this.signatures = new PairIndex();
        this.results = new PairIndex();
        this.classes = new PairIndex();
        this.interfaces = new PairIndex();
        this.libraries = new PairIndex();
        this.unions = new PairIndex();
        this.records = new Records();
        this.recordTypes = new PairIndex();
    }

    count(): uint32 {
        return this.rows.count();
    }
    at(id: TypeId): borrow<TypeRow, this> {
        return this.rows.at(id);
    }
    kind(id: TypeId): Kind {
        return this.at(id).kind();
    }
    patterned(type: TypeId): boolean {
        return this.at(type).patterned;
    }
    open(type: TypeId): boolean {
        return this.at(type).open;
    }
    scalars(type: TypeId): ScalarSet | null {
        const shape: borrow<Type> = this.at(type).shape;
        if (is<Variable>(shape)) {
            return shape.asked ? null : this.bounds.numbers(shape.declaration, shape.position);
        }
        return ScalarSet.member(this.kind(type));
    }
    // Arithmetic and numeric literals require every alternative to be numeric.
    numbers(type: TypeId): ScalarSet | null {
        const set = this.scalars(type);
        return set !== null && set.numeric() ? set : null;
    }
    numericDomain(type: TypeId): NumericDomain {
        const domain = numeric(this.kind(type));
        if (domain === null) {
            throw new Error("Expected a numeric type");
        }
        return domain;
    }
    openNumbers(type: TypeId): ScalarSet | null {
        return this.kind(type).numeric() ? null : this.numbers(type);
    }
    // Use the same loanless parameters as the declared layouts when projecting open types.
    arbitrary(type: TypeId): boolean {
        if (!this.kind(type).open()) {
            return false;
        }
        const shape = this.at(type).shape;
        return !is<Variable>(shape) || shape.asked || !this.layouts.loanless(shape.declaration, shape.position);
    }

    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId {
        const index = this.count();
        const known = this.selves.insert(contract.position, 0, index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        return this.rows.add(new TypeRow(new SelfType(contract), true, false, null));
    }

    selfOwner(id: TypeId): DeclarationId {
        const shape: borrow<Type> = this.at(id).shape;
        if (!is<SelfType>(shape)) {
            throw new Error("Expected interface self");
        }
        return shape.owner;
    }
    private signature(id: TypeId): Signature {
        const shape: borrow<Type> = this.at(id).shape;
        if (!is<Signature>(shape)) {
            throw new Error("Expected callable type");
        }
        return shape;
    }

    resultBindingId(id: TypeId): ResultBindingId {
        return this.signature(id).binding;
    }
    resultBinding(id: owned<TypeId>): borrow<ResultBinding> {
        return this.binding(this.resultBindingId(id));
    }
    hasBinding(id: ResultBindingId): boolean {
        return this.bindings.has(id);
    }
    binding(id: owned<ResultBindingId>): borrow<ResultBinding> {
        return this.bindings.at(id);
    }
    ownedBinding(): ResultBindingId {
        return this.bindings.owned;
    }
    internBinding(this: mut<Types>, binding: owned<ResultBinding>): ResultBindingId {
        return this.bindings.intern(move(binding));
    }
    resultType(id: TypeId): TypeId {
        return this.signature(id).result;
    }
    domain(id: TypeId): uint32 {
        return this.signature(id).inputs.domain;
    }
    parameterCount(id: TypeId): uint32 {
        return this.signature(id).inputs.count;
    }
    hasNonReadInput(id: TypeId): boolean {
        const passing = this.signature(id).passing;
        return passing.hasMutable || passing.hasOwned;
    }
    input(id: TypeId, position: uint32): Input {
        return this.sequences.input(this.signature(id), position);
    }
    parameterAccess(id: TypeId, position: uint32): PassingMode {
        return this.input(id, position).access;
    }
    parameterType(id: TypeId, position: uint32): TypeId {
        return this.input(id, position).type;
    }

    // The primitive vocabulary is small and closed.
    // Order of first appearance affects neither equality nor meaning.
    private knownPrimitive(kind: Kind): TypeId | null {
        for (let position: uint32 = 0; position < this.primitives.count(); position += 1) {
            const id = this.primitives.at(position);
            if (this.kind(id).same(kind)) {
                return id;
            }
        }
        return null;
    }

    existingPrimitive(kind: Kind): TypeId {
        const id = this.knownPrimitive(kind);
        if (id === null) {
            throw new Error("Primitive not prepared before publication");
        }
        return id;
    }

    primitive(this: mut<Types>, kind: Kind): TypeId {
        if (
            !kind.numeric() &&
            !kind.same(kindBoolean) &&
            !kind.same(kindChar) &&
            !kind.same(kindString) &&
            !kind.same(kindAbsence) &&
            !kind.same(kindVoid) &&
            !kind.same(kindNever)
        ) {
            throw new Error("Expected primitive");
        }
        const known = this.knownPrimitive(kind);
        if (known !== null) {
            return known;
        }
        const id = this.rows.add(new TypeRow(new Primitive(kind), false, false, null));
        this.primitives.append(id);
        return id;
    }
    // Each calculation belongs to one source site. Only the application supplies its value.
    computation(this: mut<Types>, owner: DeclarationId, site: uint32, domain: TypeId): TypeId {
        const known = this.calculations.bySite.lookup(site, domain.position);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        let slot: uint32 = 0;
        while (this.calculations.computations.lookup(owner.position, slot) !== null) {
            slot += 1;
        }
        const term = this.rows.add(
            new TypeRow(new StaticCalculation(owner, site, domain, slot, null), true, false, null),
        );
        this.calculations.bySite.insert(site, domain.position, term.position);
        this.calculations.computations.insert(owner.position, slot, term.position);
        return term;
    }

    projected(this: mut<Types>, shape: StaticCalculation, receiver: TypeId): TypeId {
        const term = this.computation(shape.declaration, shape.site, shape.domain);
        const next = this.count();
        return this.calculations.project(term, receiver, next) ?? this.rows.add(new TypeRow(shape, true, false, null));
    }

    converted(this: mut<Types>, source: TypeId, parameter: Variable, domain: TypeId): TypeId {
        const known = this.calculations.conversions.lookup(source.position, domain.position);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const shape = new StaticCalculation(
            parameter.declaration,
            source.position,
            domain,
            parameter.position,
            parameter,
        );
        const term = this.rows.add(new TypeRow(shape, true, false, null));
        this.calculations.conversions.insert(source.position, domain.position, term.position);
        return term;
    }

    computes(): boolean {
        return this.calculations.computations.count() !== 0;
    }

    calculation(owner: DeclarationId, slot: uint32): StaticCalculation | null {
        const index = this.calculations.computations.lookup(owner.position, slot);
        if (index === null) {
            return null;
        }
        const shape: borrow<Type> = this.at(new Id<TypeRow>(index)).shape;
        if (!is<StaticCalculation>(shape)) {
            throw new Error("Expected a static calculation");
        }
        return shape;
    }

    staticDomain(term: TypeId): TypeId | null {
        const shape: borrow<Type> = this.at(term).shape;
        if (is<Variable>(shape)) {
            return this.bounds.binderDomain(shape.declaration, shape.position);
        }
        if (is<StaticCalculation>(shape)) {
            return shape.domain;
        }
        return is<StaticValue>(shape) ? shape.domain : null;
    }

    staticValue(term: TypeId): Scalar {
        const shape: borrow<Type> = this.at(term).shape;
        if (!is<StaticValue>(shape)) {
            throw new Error("Not a closed static argument");
        }
        const domain = numeric(this.kind(shape.domain));
        return domain === null ? Scalar.logical(shape.bits.word3 === 1) : Scalar.number(domain, shape.bits);
    }

    constant(this: mut<Types>, value: Scalar): TypeId {
        if (!value.kind.numeric() && !value.kind.same(kindBoolean)) {
            throw new Error("Invalid static scalar");
        }
        const domain = this.primitive(value.kind);
        const key = value.kind.same(kindBoolean) ? value.bits.word3 : this.bitPatterns.intern(value.bits);
        const index = this.count();
        const prior = this.constants.insert(domain.position, key, index);
        if (prior !== null) {
            return new Id<TypeRow>(prior);
        }
        return this.rows.add(new TypeRow(new StaticValue(domain, value.bits), false, false, null));
    }

    wildcard(this: mut<Types>): TypeId {
        if (this.hole === null) {
            this.hole = this.rows.add(new TypeRow(new Wildcard(), false, true, null));
        }
        return this.hole;
    }

    constructorArity(type: TypeId): uint32 {
        const shape: borrow<Type> = this.at(type).shape;
        if (is<Variable>(shape)) {
            return this.bounds.binderArity(shape.declaration, shape.position);
        }
        return is<ConstructorType>(shape) ? shape.arity : 0;
    }

    constructorType(this: mut<Types>, owner: DeclarationId, arity: uint32, template: TypeId): TypeId {
        const index = this.count();
        const prior = this.constructors.insert(owner.position, arity, index);
        if (prior !== null) {
            return new Id<TypeRow>(prior);
        }
        return this.rows.add(new TypeRow(new ConstructorType(owner, arity, template), false, false, null));
    }

    constructorInfo(type: TypeId): ConstructorType {
        const shape: borrow<Type> = this.at(type).shape;
        if (!is<ConstructorType>(shape)) {
            throw new Error("Expected a type constructor");
        }
        return shape;
    }

    application(this: mut<Types>, head: TypeId, argumentsList: TypeList): TypeId {
        if (
            !is<Variable>(this.at(head).shape) ||
            argumentsList.count() === 0 ||
            this.constructorArity(head) !== argumentsList.count()
        ) {
            throw new Error("Invalid abstract application");
        }
        const domain = this.internSequence(argumentsList);
        const index = this.count();
        const known = this.applications.insert(head.position, domain, index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const range = this.sequences.retain(this.rows, domain, argumentsList);
        return this.rows.add(new TypeRow(new Application(head, range), true, range.patterned, null));
    }

    applicationHead(type: TypeId): TypeId {
        const shape: borrow<Type> = this.at(type).shape;
        if (!is<Application>(shape)) {
            throw new Error("Expected an abstract application");
        }
        return shape.head;
    }

    parameter(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        const index = this.count();
        const known = this.variables.insert(declaration.position, position, index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        return this.rows.add(new TypeRow(new Variable(declaration, position, false), true, false, null));
    }
    // Null if no type has it.
    parameterAt(declaration: DeclarationId, position: uint32): TypeId | null {
        const known = this.variables.lookup(declaration.position, position);
        return known === null ? null : new Id<TypeRow>(known);
    }

    // What a call has to find for the parameter.
    asked(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        const index = this.count();
        const known = this.questions.insert(declaration.position, position, index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        return this.rows.add(new TypeRow(new Variable(declaration, position, true), true, false, null));
    }

    variable(id: TypeId): Variable {
        const shape: borrow<Type> = this.at(id).shape;
        if (!is<Variable>(shape)) {
            throw new Error("Expected a type variable");
        }
        return shape;
    }

    internSequence(this: mut<Types>, items: TypeList): uint32 {
        return this.sequences.intern(items);
    }

    extendSequence(this: mut<Types>, prefix: uint32, type: TypeId): uint32 {
        this.at(type);
        return this.sequences.extend(prefix, type);
    }

    receiverEnvironment(this: mut<Types>, receiver: TypeId): Environment {
        const owner = this.nominalOwner(receiver);
        const range = this.actuals(receiver);
        const prior = this.environments.lookup(owner, range.domain, null);
        if (prior !== null) {
            return prior;
        }
        return this.environments.add(owner, range.domain, null, range);
    }

    environment(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList, self: TypeId | null): Environment {
        const domain = this.internSequence(argumentsList);
        const key = self === null ? domain : this.extendSequence(domain, self);
        const prior = this.environments.lookup(owner, key, self);
        if (prior !== null) {
            return prior;
        }
        const range = this.sequences.retain(this.rows, domain, argumentsList);
        return this.environments.add(owner, key, self, range);
    }

    bodyEnvironment(this: mut<Types>, owner: DeclarationId, values: TypeList): Environment {
        const domain = this.internSequence(values);
        const prior = this.environments.knownBody(owner, domain);
        if (prior !== null) {
            return prior;
        }
        return this.environments.body(owner, this.sequences.retain(this.rows, domain, values));
    }

    answers(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList): Environment {
        const domain = this.internSequence(argumentsList);
        const prior = this.environments.knownAnswers(owner, domain);
        if (prior !== null) {
            return prior;
        }
        const range = this.sequences.retain(this.rows, domain, argumentsList);
        return this.environments.answers(owner, range);
    }

    substitutionArgument(environment: Environment, position: uint32): TypeId {
        return this.sequences.argument(environment.actuals, position);
    }

    hasContracts(): boolean {
        return this.qualified.any();
    }
    baseType(type: TypeId): TypeId {
        const contract = this.at(type).contract;
        return contract === null ? type : contract.base;
    }
    callableOnce(type: TypeId): boolean {
        return this.at(type).once();
    }
    threadQualified(type: TypeId, capability: ThreadCapability): boolean {
        return this.at(type).qualified(capability);
    }

    qualify(this: mut<Types>, type: TypeId, sends: boolean, shares: boolean, once: boolean): TypeId {
        return this.qualified.qualify(this.rows, type, sends, shares, once);
    }

    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId {
        const open = this.open(result);
        const patterned = this.patterned(result);
        const referents = parameters.types();
        const domain = this.sequences.intern(referents);
        const inputs = this.sequences.inputs(domain, parameters);
        const next = this.results.count();
        const pair = this.results.insert(result.position, binding.position, next) ?? next;
        const index = this.count();
        const known = this.signatures.insert(inputs, pair, index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const range = this.sequences.retain(this.rows, domain, referents);
        const signature = new Signature(range, this.sequences.passing(parameters), result, binding);
        return this.rows.add(new TypeRow(signature, range.open || open, range.patterned || patterned, null));
    }

    library(this: mut<Types>, kind: Kind, actuals: TypeList): TypeId {
        const family = kind.family();
        const width = family.arity();
        if (actuals.count() !== width) {
            throw new Error("Wrong library arity");
        }
        if (kind.same(kindArray)) {
            const extent = actuals.at(width - 1);
            if (
                !this.kind(extent).same(kindWildcard) &&
                !sameTypeId(this.staticDomain(extent), this.primitive(kindUInt32))
            ) {
                throw new Error("Wrong collection extent");
            }
        }
        const domain = this.sequences.intern(actuals);
        const index = this.count();
        const prior = this.libraries.insert(family.position, domain, index);
        if (prior !== null) {
            return new Id<TypeRow>(prior);
        }
        const range = this.sequences.retain(this.rows, domain, actuals);
        return this.rows.add(new TypeRow(new LibraryType(family, range), range.open, range.patterned, null));
    }

    nativeKey(type: TypeId, mode: ResultMode, slots: NativeSlots): boolean {
        if (mode.value()) {
            return false;
        }
        const kind = this.kind(type);
        if (mode.mutable()) {
            return kind.same(kindSlice) ? slots.slice : slots.mutable;
        }
        return slots.interior && (kind.same(kindUnsafeCell) || kind.same(kindWord));
    }

    carrier(type: TypeId): Carrier | null {
        const kind = carrierKind(this.kind(type));
        return kind === null ? null : new Carrier(kind, this.argument(type, 0));
    }

    extent(type: TypeId): TypeId {
        const kind = this.kind(type);
        if (!kind.same(kindArray)) {
            throw new Error("Expected an array");
        }
        return this.argument(type, 1);
    }

    emptyExtent(term: TypeId): boolean {
        const size = this.size(term);
        return size !== null && size === 0;
    }

    size(term: TypeId): uint32 | null {
        if (this.open(term) || !this.kind(term).same(kindStaticValue)) {
            return null;
        }
        const value = this.staticValue(term);
        if (!value.kind.same(kindUInt32)) {
            throw new Error("Not an extent");
        }
        return value.bits.word3;
    }

    projectsStorage(type: TypeId): boolean {
        const shape: borrow<Type> = this.at(type).shape;
        if (is<ConstructorType>(shape)) {
            return true;
        }
        return is<StaticValue>(shape) && this.kind(shape.domain).same(kindUInt32) && shape.bits.word3 === 0;
    }
    private specialized(range: TypeRange): boolean {
        if (range.patterned) {
            return false;
        }
        for (let slot: uint32 = 0; slot < range.count; slot += 1) {
            if (this.projectsStorage(this.sequences.argument(range, slot))) {
                return true;
            }
        }
        return false;
    }

    nominal(this: mut<Types>, declaration: DeclarationId, actuals: TypeList, kind: Kind): TypeId {
        if (!kind.same(kindNominal) && !kind.same(kindInterface)) {
            throw new Error("Expected nominal type");
        }
        const domain = this.sequences.intern(actuals);
        const position = this.count();
        const known = kind.same(kindNominal)
            ? this.classes.insert(declaration.position, domain, position)
            : this.interfaces.insert(declaration.position, domain, position);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const range = this.sequences.retain(this.rows, domain, actuals);
        if (kind.same(kindInterface)) {
            return this.rows.add(new TypeRow(new InterfaceType(declaration, range), range.open, range.patterned, null));
        }
        const fixed = this.specialized(range);
        const type = this.rows.add(
            new TypeRow(new ClassType(declaration, range, fixed), range.open, range.patterned, null),
        );
        if (fixed) {
            this.storageInstances.append(type);
        }
        return type;
    }

    specializedStorage(type: TypeId): boolean {
        const shape: borrow<Type> = this.at(type).shape;
        return is<ClassType>(shape) && shape.fixed;
    }

    // Processing one closed class can discover another.
    nextStorageInstance(this: mut<Types>): TypeId | null {
        if (this.storageInstances.count() === 0) {
            return null;
        }
        const type = this.storageInstances.at(this.storageHead);
        this.storageHead += 1;
        if (this.storageHead === this.storageInstances.count()) {
            this.storageHead = 0;
            this.storageInstances.clear();
        }
        return type;
    }

    nominalCapability(id: TypeId): TransferCapability | null {
        return this.bounds.nominal(this.nominalOwner(id));
    }

    hiddenArgument(id: TypeId, slot: uint32): HiddenStorage | null {
        return this.kind(id).same(kindNominal) ? this.bounds.storage(this.nominalOwner(id), slot) : null;
    }

    nominalOwner(id: TypeId): DeclarationId {
        const shape: borrow<Type> = this.at(id).shape;
        if (is<ClassType>(shape)) {
            return shape.declaration;
        }
        if (is<InterfaceType>(shape)) {
            return shape.declaration;
        }
        throw new Error("Expected a nominal type");
    }

    // Types that stand beside each other and are no type.
    list(this: mut<Types>, items: TypeList): TypeRange {
        const domain = this.sequences.intern(items);
        return this.sequences.retain(this.rows, domain, items);
    }

    actuals(id: TypeId): TypeRange {
        const shape: borrow<Type> = this.at(id).shape;
        if (is<ClassType>(shape)) {
            return shape.actuals;
        }
        if (is<InterfaceType>(shape)) {
            return shape.actuals;
        }
        if (is<LibraryType>(shape)) {
            return shape.actuals;
        }
        if (is<Application>(shape)) {
            return shape.actuals;
        }
        if (is<RecordType>(shape)) {
            return shape.fields;
        }
        throw new Error("Expected an application");
    }

    // Whether it has type arguments or, as a record, the types of its fields.
    applied(id: TypeId): boolean {
        return is<ClassType | InterfaceType | LibraryType | Application | RecordType>(this.at(id).shape);
    }

    argumentCount(id: TypeId): uint32 {
        return this.actuals(id).count;
    }
    argument(id: TypeId | TypeRange, position: uint32): TypeId {
        const range = is<TypeRange>(id) ? id : this.actuals(id);
        return this.sequences.argument(range, position);
    }

    // The names are different. The types of the fields are the arguments of the record, in the order of the names.
    record(this: mut<Types>, fields: RecordFields, reports: mut<Reports>, span: Span): TypeId | null {
        const count = fields.count();
        if (!admitOrdering(count, reports, span)) {
            return null;
        }
        const order = new OrderedPositions(count, (left, right) => fields.names.compare(left, right));
        let types = new IdList<TypeRow>();
        for (let position: uint32 = 0; position < count; position += 1) {
            types.append(fields.type(order.at(position)));
        }
        const names = this.records.names(fields.names, order);
        return this.recordOf(names, types);
    }

    // The names of a record type in the source, before any type is formed.
    declareRecord(this: mut<Types>, site: NodeId, fields: FieldNames, reports: mut<Reports>, span: Span): boolean {
        const count = fields.count();
        if (!admitOrdering(count, reports, span)) {
            return false;
        }
        const order = new OrderedPositions(count, (left, right) => fields.compare(left, right));
        const names = this.records.names(fields, order);
        this.layouts.sites.add(site, names, order);
        return true;
    }

    // The set of names that a step of a path belongs to.
    stepNames(step: StepId): RecordNames | null {
        const row = nameRow(step);
        return row === null ? null : this.records.owner(row);
    }

    // The name of a step in a record. Null for a field of a class.
    stepName(step: StepId): string | null {
        const names = this.stepNames(step);
        const position = names === null ? null : recordPosition(step, names);
        return names === null || position === null ? null : this.records.name(names, position);
    }

    setPosition(names: RecordNames, name: string): uint32 | null {
        return this.records.position(names, name);
    }

    // The record with these names and other types.
    recordOf(this: mut<Types>, names: RecordNames, types: TypeList): TypeId {
        if (types.count() !== names.count) {
            throw new Error("Wrong number of fields");
        }
        const domain = this.sequences.intern(types);
        const index = this.count();
        const known = this.recordTypes.insert(names.set, domain, index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const range = this.sequences.retain(this.rows, domain, types);
        return this.rows.add(new TypeRow(new RecordType(names, range), range.open, range.patterned, null));
    }

    recordNames(id: TypeId): borrow<RecordNames, this> {
        const shape: borrow<Type> = this.at(id).shape;
        if (!is<RecordType>(shape)) {
            throw new Error("Expected a record");
        }
        return shape.names;
    }
    fieldAccess(record: TypeId, position: uint32): PassingMode {
        return this.records.access(this.recordNames(record), position);
    }
    fieldName(record: TypeId, position: uint32): string {
        return this.records.name(this.recordNames(record), position);
    }
    fieldPosition(record: TypeId, name: string): uint32 | null {
        return this.records.position(this.recordNames(record), name);
    }
    private alternatives(id: TypeId): borrow<TypeRange, this> {
        const shape: borrow<Type> = this.at(id).shape;
        if (!is<UnionType>(shape)) {
            throw new Error("Expected a union");
        }
        return shape.alternatives;
    }

    alternativeCount(id: TypeId): uint32 {
        return this.alternatives(id).count;
    }

    alternative(id: TypeId, position: uint32): TypeId {
        return this.sequences.argument(this.alternatives(id), position);
    }

    // The members of a union, or the type itself.
    memberCount(id: TypeId): uint32 {
        return this.kind(id).same(kindUnion) ? this.alternativeCount(id) : 1;
    }
    member(id: TypeId, position: uint32): TypeId {
        return this.kind(id).same(kindUnion) ? this.alternative(id, position) : id;
    }

    /**
     * The same union without `null`. The union itself if it has no `null`, if only one other member remains, or if the
     * program has no such type. Adds no type.
     */
    withoutAbsence(id: TypeId): TypeId {
        let rest: uint32 = 0;
        let sequence: uint32 | null = 0;
        for (let position: uint32 = 0; position < this.memberCount(id); position += 1) {
            const member = this.member(id, position);
            if (!this.kind(member).same(kindAbsence)) {
                sequence = sequence === null ? null : this.sequences.known(sequence, member);
                rest += 1;
            }
        }
        if (rest < 2 || rest === this.memberCount(id) || sequence === null) {
            return id;
        }
        const found = this.unions.lookup(sequence, rest);
        return found === null ? id : new Id<TypeRow>(found);
    }

    // What a value of the type is made of directly: one member of a union, or all fields of a record. Zero for other types.
    partCount(id: TypeId): uint32 {
        const shape: borrow<Type> = this.at(id).shape;
        if (is<UnionType>(shape)) {
            return shape.alternatives.count;
        }
        return is<RecordType>(shape) ? shape.fields.count : 0;
    }

    part(id: TypeId, position: uint32): TypeId {
        return is<RecordType>(this.at(id).shape) ? this.argument(id, position) : this.alternative(id, position);
    }

    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null {
        const unique = normalized(this.rows, this.sequences, members, reports, span);
        return unique === null ? null : this.sortedUnion(unique);
    }

    sortedUnion(this: mut<Types>, unique: TypeList): TypeId {
        if (unique.count() === 0) {
            return this.primitive(kindNever);
        }
        if (unique.count() === 1) {
            return unique.at(0);
        }
        const domain = this.sequences.intern(unique);
        const index = this.count();
        const known = this.unions.insert(domain, unique.count(), index);
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const range = this.sequences.retain(this.rows, domain, unique);
        return this.rows.add(new TypeRow(new UnionType(range), range.open, range.patterned, null));
    }
}
