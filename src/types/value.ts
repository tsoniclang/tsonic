import type { NumericKind } from "../model/core.js";
import type { CaptureId, DeclarationId, InstanceId, NodeId, TypeId, WitnessId } from "../model/ids.js";
import type { EvaluationFault } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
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
    readonly domain: NumericKind;
    readonly bits: NumericBits;

    constructor(domain: NumericKind, bits: NumericBits) {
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

export class Fields {
    private positions: PairIndex;
    private width: uint32;
    readonly hook: DeclarationId | null;
    readonly reference: boolean;
    readonly materializable: boolean;

    constructor(reference: boolean, hook: DeclarationId | null, mustFinish: boolean) {
        this.positions = new PairIndex();
        this.width = 0;
        this.hook = hook;
        this.reference = reference;
        this.materializable = !reference && hook === null && !mustFinish;
    }

    add(this: mut<Fields>, field: uint32): void {
        if (this.positions.insert(field, 0, this.width) !== null) throw new Error("Repeated field");
        this.width += 1;
    }

    count(): uint32 { return this.width; }

    position(field: DeclarationId): uint32 {
        const slot = this.positions.lookup(field.index(), 0);
        if (slot === null) throw new Error("Missing receiver field");
        return slot;
    }
}

const zeroBits = new NumericBits(0, 0);

export class DefaultValue implements ImplicitlyCopyable {
    private readonly number: ConstantNumber | null;
    private readonly logical: boolean;

    constructor(domain: NumericKind | null, logical: boolean) {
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

export interface SlotOwner {
    read(position: uint32): RuntimeValue | null;
    take(this: mut<SlotOwner>, position: uint32): RuntimeValue | null;
    write(this: mut<SlotOwner>, position: uint32, value: Stored, retain: boolean): void;
}

export class Location {
    readonly kind: "Location";
    private owner: SlotOwner;
    private readonly position: uint32;

    constructor(owner: SlotOwner, position: uint32) {
        this.kind = "Location";
        this.owner = owner;
        this.position = position;
    }

    read(): RuntimeValue | null { return this.owner.read(this.position); }
    take(this: mut<Location>): RuntimeValue | null { return this.owner.take(this.position); }

    write(this: mut<Location>, value: Stored, retain: boolean): void {
        this.owner.write(this.position, value, retain);
    }
}

export function storedLocation(slot: Stored): Location | null {
    if (slot === null || slot === true || slot === false || slot === "Absence") return null;
    return slot.kind === "Location" ? slot : null;
}

export function readStored(slot: Stored): RuntimeValue | null {
    if (slot === null || slot === true || slot === false || slot === "Absence") return slot;
    return slot.kind === "Location" ? slot.read() : slot;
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

export class Aggregate implements SlotOwner {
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

    append(this: mut<Aggregate>, value: Stored): void {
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

    private slot(position: uint32): Stored {
        const slot = this.storedPosition(position);
        return slot === null ? this.defaultElement() : rowAt(this.values, slot);
    }

    constantAt(position: owned<uint32>): ConstantProjection {
        const slot = this.storedPosition(position);
        if (slot === null) return this.defaultElement();
        const value = rowAt(this.values, slot);
        if (value === null) throw new Error("Missing published constant slot");
        if (value === true || value === false || value === "Absence") return value;
        if (value.kind === "Location" || value.kind === "Error" || value.kind === "Callable" || value.kind === "Interface") {
            throw new Error("Missing published constant slot");
        }
        return projectConstant(value);
    }

    address(position: uint32): Location {
        return storedLocation(this.slot(position)) ?? new Location(this, position);
    }

    read(position: uint32): RuntimeValue | null {
        return readStored(this.slot(position));
    }

    take(this: mut<Aggregate>, position: uint32): RuntimeValue | null {
        if (this.fields === null) throw new Error("Cannot move an indexed place");
        return takeStored(exchangeRow<Stored>(this.values, position, null));
    }

    write(this: mut<Aggregate>, position: uint32, value: Stored, retain: boolean): void {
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
export type ConstantValue = ScalarConstant | Aggregate;

class AggregateView implements ImplicitlyCopyable {
    readonly kind: AggregateKind;
    readonly subject: borrow<Aggregate>;

    constructor(subject: Aggregate) {
        this.kind = subject.kind;
        this.subject = subject;
    }
}

export type ConstantProjection = ScalarConstant | AggregateView;

export function projectConstant(value: ConstantValue): ConstantProjection {
    if (value === true || value === false || value === "Absence") return value;
    if (value.kind === "Number" || value.kind === "Text" || value.kind === "Fin") return value;
    return new AggregateView(value);
}

export class Callable {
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

    constructor(first: Span, trail: List<Span>) {
        this.first = first;
        this.trail = trail;
    }
}

export class LanguageError {
    readonly kind: "Error";
    readonly type: TypeId;
    readonly reason: EvaluationFault;
    readonly text: string | null;
    origin: FailureOrigin | null;

    constructor(type: TypeId, reason: EvaluationFault, text: string | null) {
        this.kind = "Error";
        this.origin = null;
        this.type = type;
        this.reason = reason;
        this.text = text;
    }
}

export class InterfaceValue implements SlotOwner {
    readonly kind: "Interface";
    readonly type: TypeId;
    readonly payload: Aggregate;
    readonly witness: WitnessId;

    constructor(type: TypeId, payload: Aggregate, witness: WitnessId) {
        this.kind = "Interface";
        this.type = type;
        this.payload = payload;
        this.witness = witness;
    }

    read(position: uint32): RuntimeValue | null {
        if (position !== 0) throw new Error("Invalid interface view");
        return this;
    }

    take(this: mut<InterfaceValue>, _position: uint32): RuntimeValue | null { throw new Error("Read-only interface view"); }

    write(this: mut<InterfaceValue>, _position: uint32, _value: Stored, _retain: boolean): void {
        throw new Error("Read-only interface view");
    }
}

export type RuntimeValue = ConstantValue | Callable | LanguageError | InterfaceValue;

export function constantValue(value: Stored): ConstantValue | null {
    if (value === null || value === true || value === false || value === "Absence") return value;
    if (value.kind === "Location" || value.kind === "Callable" || value.kind === "Error" || value.kind === "Interface") return null;
    return value;
}

export function aggregate(value: RuntimeValue | null): Aggregate | null {
    if (value === null || value === true || value === false || value === "Absence") return null;
    return value.kind === "FixedArray" || value.kind === "Nominal" ? value : null;
}
