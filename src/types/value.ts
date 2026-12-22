import { type NumericDomain } from "../model/type-kinds.js";
import type { CaptureId, DeclarationId, InstanceId, NodeId, TypeId, WitnessId } from "../model/ids.js";
import type { EvaluationFault } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { NumericBits } from "../platform/bits.js";

export class ConstantText implements ImplicitlyCopyable {
    readonly kind: "Text";
    readonly value: string;
    constructor(value: string) {
        this.kind = "Text";
        this.value = value;
    }
}

export class ConstantNumber implements ImplicitlyCopyable {
    readonly kind: "Number";
    readonly domain: NumericDomain;
    readonly bits: NumericBits;

    constructor(domain: NumericDomain, bits: NumericBits) {
        this.kind = "Number";
        this.domain = domain;
        this.bits = bits;
    }
}

export class ConstantFin implements ImplicitlyCopyable {
    readonly kind: "Fin";
    readonly type: TypeId;
    readonly index: uint32;

    constructor(type: TypeId, index: uint32) {
        this.kind = "Fin";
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

const zeroBits = new NumericBits(0, 0);

export class DefaultValue implements ImplicitlyCopyable {
    private readonly number: ConstantNumber | null;
    private readonly logical: boolean;

    constructor(domain: NumericDomain | null, logical: boolean) {
        if (domain !== null && logical) throw new Error("Conflicting array defaults");
        this.number = domain === null ? null : new ConstantNumber(domain, zeroBits);
        this.logical = logical;
    }

    value(): ScalarConstant {
        if (this.number !== null) return this.number;
        return this.logical ? false : "Absence";
    }
}

export type Stored = RuntimeValue | Location | null;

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
    readonly kind: "Location";
    readonly position: uint32;
    readonly call: CallId | null;
    readonly component: AggregateId | null;
    readonly view: InterfaceValue | null;

    private constructor(position: uint32, call: CallId | null, component: AggregateId | null, view: InterfaceValue | null) {
        this.kind = "Location";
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

export function storedLocation(slot: Stored): Location | null {
    if (slot === null || slot === true || slot === false || slot === "Absence") return null;
    return slot.kind === "Location" ? slot : null;
}

export function readDirect(slot: Stored): RuntimeValue | null {
    if (slot === null || slot === true || slot === false || slot === "Absence") return slot;
    if (slot.kind === "Location") throw new Error("Indirect location");
    return slot;
}

export function releaseStored(slot: owned<Stored>): RuntimeValue | null {
    if (slot === null || slot === true || slot === false || slot === "Absence") return slot;
    return slot.kind === "Location" ? null : slot;
}

export function takeStored(slot: owned<Stored>): RuntimeValue | null {
    if (slot === null || slot === true || slot === false || slot === "Absence") return slot;
    if (slot.kind === "Location") throw new Error("Cannot take a borrowed slot");
    return slot;
}

type AggregateKind = "FixedArray" | "Nominal";

export class Aggregate {
    readonly kind: AggregateKind;
    readonly type: TypeId;
    readonly count: uint32;
    readonly fields: Fields | null;
    readonly fill: DefaultValue | null;
    private readonly identity: uint32 | null;
    private values: List<Stored>;
    private changed: PairIndex | null;
    private outstanding: uint32;
    private installed: Uint32Vector | null;

    constructor(type: TypeId, count: uint32, fill: DefaultValue | null, fields: Fields | null, identity: uint32 | null) {
        if ((fields !== null && fields.reference) !== (identity !== null)) throw new Error("Invalid aggregate identity");
        this.identity = identity;
        this.values = createList<Stored>();
        this.changed = null;
        this.outstanding = 0;
        this.installed = null;
        this.kind = fields === null ? "FixedArray" : "Nominal";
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

    private defaultElement(): ScalarConstant {
        if (this.fill === null) throw new Error("Missing array default");
        return this.fill.value();
    }

    constantAt(position: uint32): ConstantValue {
        const slot = this.storedPosition(position);
        if (slot === null) return this.defaultElement();
        const value = rowAt(this.values, slot);
        if (value === null) throw new Error("Missing published constant slot");
        if (value === true || value === false || value === "Absence") return value;
        if (value.kind === "Location" || value.kind === "Error" || value.kind === "Callable" || value.kind === "Interface") {
            throw new Error("Missing published constant slot");
        }
        return value;
    }

    publishChild(this: mut<Aggregate>, slot: uint32, child: AggregateId): void {
        if (!child.published) throw new Error("Unpublished child");
        replaceRow<Stored>(this.values, slot, child);
    }

    direct(position: uint32): RuntimeValue | null {
        const slot = this.storedPosition(position);
        return slot === null ? this.defaultElement() : readDirect(rowAt(this.values, slot));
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
        const binding = storedLocation(value) !== null;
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

export type FinResult = ConstantFin | "Absence";
type ScalarConstant = ConstantNumber | ConstantText | boolean | FinResult;
export type ConstantValue = ScalarConstant | AggregateId;

export class AggregateId implements ImplicitlyCopyable {
    readonly kind: AggregateKind;
    readonly type: TypeId;
    readonly position: uint32;
    readonly published: boolean;

    constructor(value: Aggregate, position: uint32, published: boolean) {
        this.kind = value.kind;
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
        appendRow<Aggregate | null>(this.rows, value);
        return id;
    }

    at(id: owned<AggregateId>): borrow<Aggregate> {
        if (this.rows === null || id.published !== this.published) throw new Error("Wrong aggregate table");
        const row = rowAt(this.rows, id.position);
        if (row === null || row.kind !== id.kind || row.type.index() !== id.type.index()) throw new Error("Missing aggregate");
        return row;
    }

    edit(this: mut<AggregateTable>, id: owned<AggregateId>): mut<Aggregate> {
        if (this.rows === null || this.published || id.published) throw new Error("Immutable aggregate");
        let row = editRow(this.rows, id.position);
        if (row === null || row.kind !== id.kind || row.type.index() !== id.type.index()) throw new Error("Missing aggregate");
        return row;
    }

    take(this: mut<AggregateTable>, id: AggregateId): Aggregate {
        if (this.rows === null || this.published || id.published) throw new Error("Immutable aggregate");
        const value = exchangeRow<Aggregate | null>(this.rows, id.position, null);
        if (value === null || value.kind !== id.kind || value.type.index() !== id.type.index()) throw new Error("Missing aggregate");
        return value;
    }

    rewind(this: mut<AggregateTable>, mark: uint32): void {
        if (!this.published || mark > this.count()) throw new Error("Invalid publication mark");
        if (this.rows === null) return;
        while (rowCount(this.rows) > mark) popRow(this.rows);
    }
}

export class Callable implements ImplicitlyCopyable {
    readonly kind: "Callable";
    readonly type: TypeId;
    readonly site: NodeId;
    readonly creator: InstanceId | null;
    readonly environment: CaptureId | null;

    constructor(type: TypeId, site: NodeId, creator: InstanceId | null, environment: CaptureId | null) {
        this.kind = "Callable";
        this.type = type;
        this.site = site;
        this.creator = creator;
        this.environment = environment;
    }
}

export class FailureOrigin {
    readonly first: Span;
    readonly trail: List<Span>;

    constructor(first: Span, trail: owned<List<Span>>) {
        this.first = first;
        this.trail = trail;
    }
}

export class FailureId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
    index(): uint32 { return this.position; }
}

export class LanguageError implements ImplicitlyCopyable {
    readonly kind: "Error";
    readonly type: TypeId;
    readonly reason: EvaluationFault;
    readonly text: string | null;
    readonly origin: FailureId | null;

    constructor(type: TypeId, reason: EvaluationFault, text: string | null, origin: FailureId | null) {
        this.kind = "Error";
        this.origin = origin;
        this.type = type;
        this.reason = reason;
        this.text = text;
    }
}

export class InterfaceValue implements ImplicitlyCopyable {
    readonly kind: "Interface";
    readonly type: TypeId;
    readonly payload: AggregateId;
    readonly witness: WitnessId;

    constructor(type: TypeId, payload: AggregateId, witness: WitnessId) {
        this.kind = "Interface";
        this.type = type;
        this.payload = payload;
        this.witness = witness;
    }
}

export type RuntimeValue = ConstantValue | Callable | LanguageError | InterfaceValue;

export function thrownError(value: Stored): LanguageError {
    if (value === null || value === true || value === false || value === "Absence" || value.kind !== "Error") {
        throw new Error("Missing thrown value");
    }
    return value;
}

export function constantValue(value: Stored): ConstantValue | null {
    if (value === null || value === true || value === false || value === "Absence") return value;
    if (value.kind === "Location" || value.kind === "Callable" || value.kind === "Error" || value.kind === "Interface") return null;
    return value;
}

export function publishedConstant(value: ConstantValue): ConstantValue {
    const id = aggregate(value);
    if (id !== null && !id.published) throw new Error("Unpublished aggregate");
    return value;
}

export function aggregate(value: RuntimeValue | null): AggregateId | null {
    if (value === null || value === true || value === false || value === "Absence") return null;
    return value.kind === "FixedArray" || value.kind === "Nominal" ? value : null;
}
