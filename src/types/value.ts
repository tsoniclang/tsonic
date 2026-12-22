import { Kind, kindAbsence, kindBoolean } from "./domains.js";
import { type NumericDomain } from "../names/standard.js";
import { onLeft, projectLeft, projectRight, variantLeft, variantRight, type Variant } from "../platform/choice.js";
import { type CaptureId, type InstanceId, type WitnessId } from "../base/ids.js";
import { type TypeId } from "./type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { Fault } from "./operators.js";
import type { Span } from "../source/span.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { move, Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { NumericBits } from "../platform/bits.js";

export class Scalar implements ImplicitlyCopyable {
    readonly kind: Kind;
    readonly bits: NumericBits;

    private constructor(kind: Kind, bits: NumericBits) {
        this.kind = kind;
        this.bits = bits;
    }

    static number(domain: NumericDomain, bits: NumericBits): Scalar { return new Scalar(new Kind(domain), bits); }
    static logical(value: boolean): Scalar { return new Scalar(kindBoolean, value ? new NumericBits(0, 1) : zeroBits); }
    static absent(): Scalar { return new Scalar(kindAbsence, zeroBits); }

    booleanValue(): boolean | null { return this.kind.same(kindBoolean) ? this.bits.low === 1 : null; }
}

export const zeroBits = new NumericBits(0, 0);
const trueScalar = Scalar.logical(true);
const falseScalar = Scalar.logical(false);

export function truth(value: boolean): Scalar { return value ? trueScalar : falseScalar; }

export class ConstantFin implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly index: uint32;

    constructor(type: TypeId, index: uint32) {
        this.type = type;
        this.index = index;
    }
}

export class Fields implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly hook: DeclarationId | null;
    readonly reference: boolean;
    readonly materializable: boolean;

    constructor(declaration: DeclarationId, reference: boolean, hook: DeclarationId | null, mustFinish: boolean) {
        this.declaration = declaration;
        this.hook = hook;
        this.reference = reference;
        this.materializable = !reference && hook === null && !mustFinish;
    }
}

type Literal = Variant<string, ConstantFin>;
type OtherConstant = Variant<AggregateId, Literal>;
export type ConstantValue = Variant<Scalar, OtherConstant>;

type ObjectValue = Variant<InterfaceValue, LanguageError>;
type Live = Variant<Callable, ObjectValue>;
export type RuntimeValue = Variant<ConstantValue, Live>;
export type Slot = Variant<RuntimeValue, Location>;
export type Stored = Slot | null;

export function scalarConstant(value: Scalar): ConstantValue { return variantLeft<Scalar, OtherConstant>(value); }

export function constantScalar(value: ConstantValue): Scalar | null { return projectLeft(value); }

function literal(value: Literal): ConstantValue {
    return variantRight<Scalar, OtherConstant>(variantRight<AggregateId, Literal>(value));
}

export function constantText(value: ConstantValue): string | null {
    const other = projectRight(value);
    if (other === null) return null;
    const item = projectRight(other);
    return item === null ? null : projectLeft(item);
}

export function constantFin(value: ConstantValue): ConstantFin | null {
    const other = projectRight(value);
    if (other === null) return null;
    const item = projectRight(other);
    return item === null ? null : projectRight(item);
}

export function constantAggregate(value: ConstantValue): AggregateId | null {
    const other = projectRight(value);
    return other === null ? null : projectLeft(other);
}

export function runtime(value: ConstantValue): RuntimeValue { return variantLeft<ConstantValue, Live>(value); }

export function aggregateConstant(id: AggregateId): ConstantValue {
    return variantRight<Scalar, OtherConstant>(variantLeft<AggregateId, Literal>(id));
}

export function composite(id: AggregateId): RuntimeValue { return runtime(aggregateConstant(id)); }

export function textValue(text: string): RuntimeValue {
    return runtime(literal(variantLeft<string, ConstantFin>(text)));
}

export function boundedValue(type: TypeId, index: uint32): RuntimeValue {
    return runtime(literal(variantRight<string, ConstantFin>(new ConstantFin(type, index))));
}

export function numericValue(domain: NumericDomain, bits: NumericBits): RuntimeValue {
    return runtime(scalarConstant(Scalar.number(domain, bits)));
}

export class LiteralValues {
    private readonly positive: RuntimeValue;
    private readonly negative: RuntimeValue;
    readonly absence: RuntimeValue;

    constructor() {
        this.positive = runtime(scalarConstant(trueScalar));
        this.negative = runtime(scalarConstant(falseScalar));
        this.absence = runtime(scalarConstant(Scalar.absent()));
    }

    logical(value: boolean): RuntimeValue { return value ? this.positive : this.negative; }
}

export function scalar(value: RuntimeValue | null): Scalar | null {
    const item = constantValue(value);
    return item === null ? null : constantScalar(item);
}

export function logical(value: RuntimeValue | null): boolean | null {
    const item = scalar(value);
    return item === null ? null : item.booleanValue();
}

export function absent(value: RuntimeValue | null): boolean {
    const item = scalar(value);
    return item !== null && item.kind.same(kindAbsence);
}

export function callableValue(value: Callable): RuntimeValue {
    return variantRight<ConstantValue, Live>(variantLeft<Callable, ObjectValue>(value));
}

export function callable(value: RuntimeValue | null): Callable | null {
    if (value === null) return null;
    const live = projectRight(value);
    return live === null ? null : projectLeft(live);
}

function object(value: ObjectValue): RuntimeValue {
    return variantRight<ConstantValue, Live>(variantRight<Callable, ObjectValue>(value));
}

export function interfaceValue(value: InterfaceValue): RuntimeValue {
    return object(variantLeft<InterfaceValue, LanguageError>(value));
}

export function errorValue(error: LanguageError): RuntimeValue {
    return object(variantRight<InterfaceValue, LanguageError>(error));
}

function objectValue(value: RuntimeValue | null): ObjectValue | null {
    if (value === null) return null;
    const live = projectRight(value);
    return live === null ? null : projectRight(live);
}

export function view(value: RuntimeValue | null): InterfaceValue | null {
    const item = objectValue(value);
    return item === null ? null : projectLeft(item);
}

export function thrownError(value: RuntimeValue | null): LanguageError {
    const item = objectValue(value);
    const error = item === null ? null : projectRight(item);
    if (error === null) throw new Error("Missing thrown value");
    return error;
}

export function direct(value: RuntimeValue): Slot { return variantLeft<RuntimeValue, Location>(value); }
export function indirect(location: Location): Slot { return variantRight<RuntimeValue, Location>(location); }

export class CallId implements ImplicitlyCopyable {
    private readonly position: uint32;
    private readonly ordinal: uint32;

    constructor(position: uint32, ordinal: uint32) {
        this.position = position;
        this.ordinal = ordinal;
    }

    index(): uint32 { return this.position; }

    same(other: CallId): boolean {
        return this.position === other.position && this.ordinal === other.ordinal;
    }
}

export class Location implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly call: CallId | null;
    readonly component: AggregateId | null;
    readonly view: InterfaceValue | null;

    private constructor(position: uint32, call: CallId | null, component: AggregateId | null, view: InterfaceValue | null) {
        this.position = position;
        this.call = call;
        this.component = component;
        this.view = view;
    }

    static activation(call: CallId, position: uint32): Location {
        return new Location(position, call, null, null);
    }

    static element(owner: AggregateId, position: uint32): Location {
        return new Location(position, null, owner, null);
    }

    static interfaceView(value: InterfaceValue): Location {
        return new Location(0, null, null, value);
    }

    // Captures are addressed directly in the current evaluation's capture store.
    static capture(position: uint32): Location {
        return new Location(position, null, null, null);
    }
}

export function isLocation(slot: Stored): boolean { return slot !== null && !onLeft(slot); }

export function storedLocation(slot: Stored): Location | null { return slot === null ? null : projectRight(slot); }

export function readDirect(slot: Stored): RuntimeValue | null {
    if (slot === null) return null;
    const value = projectLeft(slot);
    if (value === null) throw new Error("Indirect location");
    return value;
}

export function releaseStored(slot: owned<Stored>): RuntimeValue | null {
    return slot === null ? null : projectLeft(slot);
}

export function takeStored(slot: owned<Stored>): RuntimeValue | null {
    if (slot === null) return null;
    const value = projectLeft(slot);
    if (value === null) throw new Error("Cannot take a borrowed slot");
    return value;
}

export class Aggregate {
    readonly array: boolean;
    readonly type: TypeId;
    readonly count: uint32;
    readonly fields: Fields | null;
    readonly fill: ConstantValue | null;
    private readonly identity: uint32 | null;
    private values: List<Stored>;
    private changed: PairIndex | null;
    private outstanding: uint32;
    private installed: Uint32Vector | null;

    constructor(type: TypeId, count: uint32, fill: ConstantValue | null, fields: Fields | null, identity: uint32 | null) {
        if ((fields !== null && fields.reference) !== (identity !== null)) throw new Error("Invalid aggregate identity");
        this.identity = identity;
        this.values = createList<Stored>();
        this.changed = null;
        this.outstanding = 0;
        this.installed = null;
        this.array = fields === null;
        this.type = type;
        this.count = count;
        this.fill = fill;
        this.fields = fields;
    }

    sameIdentity(other: Aggregate): boolean {
        if (this.identity === null || other.identity === null) throw new Error("Identity comparison needs reference operands");
        return this.identity === other.identity;
    }

    append(this: mut<Aggregate>, value: owned<Stored>): void {
        if (this.fill !== null || rowCount(this.values) >= this.count) throw new Error("No pending slot");
        appendRow(this.values, value);
    }

    stored(): uint32 { return rowCount(this.values); }
    key(slot: uint32): uint32 { return this.changed === null ? slot : this.changed.leftAt(slot); }
    storedAt(slot: uint32): Stored { return rowAt(this.values, slot); }

    begin(this: mut<Aggregate>): void { this.outstanding = this.count; }
    complete(): boolean { return this.outstanding === 0; }
    releaseCount(): uint32 { return this.complete() ? this.stored() : this.installed === null ? 0 : this.installed.count(); }

    takeForRelease(this: mut<Aggregate>, slot: uint32): RuntimeValue | null {
        const position = this.installed === null ? slot : this.installed.at(slot);
        return releaseStored(exchangeRow<Stored>(this.values, position, null));
    }

    private storedPosition(position: uint32): uint32 | null {
        if (position >= this.count) invalidRange("Invalid slot");
        if (this.fill === null) return position;
        return this.changed === null ? null : this.changed.lookup(position, 0);
    }

    private defaultElement(): ConstantValue {
        if (this.fill === null) throw new Error("Missing array default");
        return this.fill;
    }

    constantAt(position: uint32): ConstantValue {
        const slot = this.storedPosition(position);
        if (slot === null) return this.defaultElement();
        const value = constantValue(readDirect(rowAt(this.values, slot)));
        if (value === null) throw new Error("Missing published constant slot");
        return value;
    }

    publishChild(this: mut<Aggregate>, slot: uint32, child: AggregateId): void {
        if (!child.published) throw new Error("Unpublished child");
        replaceRow<Stored>(this.values, slot, direct(composite(child)));
    }

    direct(position: uint32): RuntimeValue | null {
        const slot = this.storedPosition(position);
        return slot === null ? runtime(this.defaultElement()) : readDirect(rowAt(this.values, slot));
    }

    binding(position: uint32): Location | null {
        const slot = this.storedPosition(position);
        return slot === null ? null : storedLocation(rowAt(this.values, slot));
    }

    take(this: mut<Aggregate>, position: uint32): RuntimeValue | null {
        if (this.fields === null) throw new Error("Cannot move an indexed place");
        return takeStored(exchangeRow<Stored>(this.values, position, null));
    }

    write(this: mut<Aggregate>, position: uint32, value: owned<Stored>, retain: boolean): void {
        if (position >= this.count) invalidRange("Invalid slot");
        const binding = isLocation(value);
        if (binding && (this.fields === null || this.complete() || rowAt(this.values, position) !== null)) {
            throw new Error("Loan outside field initialization");
        }
        if (this.fill === null) {
            if (this.outstanding !== 0 && value !== null && rowAt(this.values, position) === null) {
                this.outstanding -= 1;
                if (this.outstanding === 0) this.installed = null;
                else if (retain && !binding) {
                    if (this.installed === null) this.installed = new Uint32Vector(this.count);
                    this.installed.append(position);
                }
            }
            replaceRow(this.values, position, value);
            return;
        }
        if (this.changed === null) this.changed = new PairIndex();
        const slot = this.changed.insert(position, 0, rowCount(this.values));
        if (slot === null) appendRow(this.values, value);
        else replaceRow(this.values, slot, value);
    }
}

export class AggregateId implements ImplicitlyCopyable {
    readonly array: boolean;
    readonly type: TypeId;
    readonly position: uint32;
    readonly published: boolean;

    constructor(value: Aggregate, position: uint32, published: boolean) {
        this.array = value.array;
        this.type = value.type;
        this.position = position;
        this.published = published;
    }
}

export class AggregateTable {
    private rows: List<Aggregate | null> | null;
    private readonly published: boolean;

    private constructor(published: boolean) {
        this.rows = null;
        this.published = published;
    }

    static working(): AggregateTable { return new AggregateTable(false); }
    static constants(): AggregateTable { return new AggregateTable(true); }

    count(): uint32 { return this.rows === null ? 0 : rowCount(this.rows); }

    add(this: mut<AggregateTable>, value: owned<Aggregate>): AggregateId {
        if (this.rows === null) this.rows = createList<Aggregate | null>();
        const id = new AggregateId(value, rowCount(this.rows), this.published);
        appendRow<Aggregate | null>(this.rows, move(value));
        return id;
    }

    at(id: owned<AggregateId>): borrow<Aggregate> {
        if (this.rows === null || id.published !== this.published) throw new Error("Wrong aggregate table");
        const row = rowAt(this.rows, id.position);
        if (row === null || row.array !== id.array || row.type.position !== id.type.position) throw new Error("Missing aggregate");
        return row;
    }

    edit(this: mut<AggregateTable>, id: owned<AggregateId>): mut<Aggregate> {
        if (this.rows === null || this.published || id.published) throw new Error("Immutable aggregate");
        let row = editRow(this.rows, id.position);
        if (row === null || row.array !== id.array || row.type.position !== id.type.position) throw new Error("Missing aggregate");
        return row;
    }

    take(this: mut<AggregateTable>, id: AggregateId): Aggregate {
        if (this.rows === null || this.published || id.published) throw new Error("Immutable aggregate");
        const value = exchangeRow<Aggregate | null>(this.rows, id.position, null);
        if (value === null || value.array !== id.array || value.type.position !== id.type.position) throw new Error("Missing aggregate");
        return move(value);
    }

    rewind(this: mut<AggregateTable>, mark: uint32): void {
        if (!this.published || mark > this.count()) throw new Error("Invalid publication mark");
        if (this.rows === null) return;
        while (rowCount(this.rows) > mark) popRow(this.rows);
    }
}

export class Callable implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: NodeId;
    readonly creator: InstanceId | null;
    readonly environment: CaptureId | null;

    constructor(type: TypeId, site: NodeId, creator: InstanceId | null, environment: CaptureId | null) {
        this.type = type;
        this.site = site;
        this.creator = creator;
        this.environment = environment;
    }
}

export class FailureOrigin {
    readonly first: Span;
    private trail: List<Span> | null;

    constructor(first: Span, trail: owned<List<Span>>) {
        this.first = first;
        this.trail = move(trail);
    }

    count(): uint32 {
        if (this.trail === null) throw new Error("Missing failure trail");
        return rowCount(this.trail);
    }

    takeTrail(this: owned<FailureOrigin>): List<Span> {
        const trail = move(this.trail);
        this.trail = null;
        if (trail === null) throw new Error("Missing failure trail");
        return move(trail);
    }
}

export class FailureId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
    index(): uint32 { return this.position; }
}

export class LanguageError implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly reason: Fault;
    readonly text: string | null;
    readonly origin: FailureId | null;

    constructor(type: TypeId, reason: Fault, text: string | null, origin: FailureId | null) {
        this.origin = origin;
        this.type = type;
        this.reason = reason;
        this.text = text;
    }
}

export class InterfaceValue implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly payload: AggregateId;
    readonly witness: WitnessId;

    constructor(type: TypeId, payload: AggregateId, witness: WitnessId) {
        this.type = type;
        this.payload = payload;
        this.witness = witness;
    }
}

export function constantValue(value: RuntimeValue | null): ConstantValue | null {
    return value === null ? null : projectLeft(value);
}

export function publishedConstant(value: ConstantValue): ConstantValue {
    const id = constantAggregate(value);
    if (id !== null && !id.published) throw new Error("Unpublished aggregate");
    return value;
}

export function aggregate(value: RuntimeValue | null): AggregateId | null {
    const item = constantValue(value);
    return item === null ? null : constantAggregate(item);
}
