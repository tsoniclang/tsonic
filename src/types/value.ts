import type { NumericKind } from "../model/core.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import type { EvaluationFault } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { PairIndex } from "../platform/pair-index.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { NumericBits } from "./numbers.js";

export class ConstantText {
    readonly kind: "Text" = "Text";
    readonly value: string;
    constructor(value: string) { this.value = value; }
}

export class ConstantNumber {
    readonly kind: "Number" = "Number";
    readonly domain: NumericKind;
    readonly bits: NumericBits;

    constructor(domain: NumericKind, bits: NumericBits) {
        this.domain = domain;
        this.bits = bits;
    }
}

export class ConstantFin {
    readonly kind: "Fin" = "Fin";
    readonly type: TypeId;
    readonly index: uint32;

    constructor(type: TypeId, index: uint32) {
        this.type = type;
        this.index = index;
    }
}

export class Fields {
    private positions = new PairIndex();
    private width: uint32 = 0;
    readonly hook: DeclarationId | null;
    readonly materializable: boolean;

    constructor(identity: boolean, hook: DeclarationId | null, mustFinish: boolean) {
        this.hook = hook;
        this.materializable = !identity && hook === null && !mustFinish;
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

class Overrides {
    readonly positions = new PairIndex();
    readonly keys = new List<uint32>();
}

export type DefaultValue = ConstantNumber | false | "Absence";

export type Stored = RuntimeValue | Location | null;

export interface SlotOwner {
    read(position: uint32): RuntimeValue | null;
    write(this: mut<SlotOwner>, position: uint32, value: Stored, retain: boolean): void;
}

export class Location {
    readonly kind = "Location";
    private readonly owner: SlotOwner;
    private readonly position: uint32;

    constructor(owner: SlotOwner, position: uint32) {
        this.owner = owner;
        this.position = position;
    }

    read(): RuntimeValue | null { return this.owner.read(this.position); }

    write(this: mut<Location>, value: Stored, retain: boolean): void {
        this.owner.write(this.position, value, retain);
    }
}

export function location(slot: Stored): slot is Location {
    return slot !== null && slot !== true && slot !== false && slot !== "Absence" && slot.kind === "Location";
}

export class Aggregate implements SlotOwner {
    readonly kind: "FixedArray" | "Nominal";
    readonly type: TypeId;
    readonly count: uint32;
    readonly fields: Fields | null;
    readonly fill: DefaultValue | null;
    private readonly values = new List<Stored>();
    private changed: Overrides | null = null;
    private outstanding: uint32 = 0;
    private installed: List<uint32> | null = null;

    constructor(type: TypeId, count: uint32, fill: DefaultValue | null, fields: Fields | null) {
        this.kind = fields === null ? "FixedArray" : "Nominal";
        this.type = type;
        this.count = count;
        this.fill = fill;
        this.fields = fields;
    }

    append(this: mut<Aggregate>, value: Stored): void {
        if (this.fill !== null || this.values.count() >= this.count) throw new Error("No pending slot");
        this.values.append(value);
    }

    stored(): uint32 { return this.values.count(); }
    key(slot: uint32): uint32 { return this.changed?.keys.at(slot) ?? slot; }
    storedAt(slot: uint32): Stored { return this.values.at(slot); }

    begin(this: mut<Aggregate>): void { this.outstanding = this.count; }
    complete(): boolean { return this.outstanding === 0; }
    releaseCount(): uint32 { return this.complete() ? this.stored() : this.installed?.count() ?? 0; }
    releaseAt(slot: uint32): RuntimeValue | null {
        const value = this.storedAt(this.installed?.at(slot) ?? slot);
        return location(value) ? null : value;
    }

    private slot(position: uint32): Stored {
        if (position >= this.count) throw new RangeError("Invalid slot");
        if (this.fill === null) return this.values.at(position);
        const slot = this.changed?.positions.lookup(position, 0);
        return slot === undefined || slot === null ? this.fill : this.values.at(slot);
    }

    address(position: uint32): Location {
        const slot = this.slot(position);
        return location(slot) ? slot : new Location(this, position);
    }

    read(position: uint32): RuntimeValue | null {
        const value = this.slot(position);
        return location(value) ? value.read() : value;
    }

    write(this: mut<Aggregate>, position: uint32, value: Stored, retain: boolean): void {
        if (position >= this.count) throw new RangeError("Invalid slot");
        if (location(value) && (this.fields === null || this.complete() || this.values.at(position) !== null)) {
            throw new Error("Loan outside field initialization");
        }
        if (this.fill === null) {
            if (this.outstanding !== 0 && value !== null && this.values.at(position) === null) {
                this.outstanding -= 1;
                if (this.outstanding === 0) this.installed = null;
                else if (retain && !location(value)) {
                    this.installed ??= new List<uint32>();
                    this.installed.append(position);
                }
            }
            this.values.replace(position, value);
            return;
        }
        this.changed ??= new Overrides();
        const slot = this.changed.positions.insert(position, 0, this.values.count());
        if (slot === null) {
            this.values.append(value);
            this.changed.keys.append(position);
        } else this.values.replace(slot, value);
    }
}

export type ConstantValue = ConstantNumber | ConstantText | boolean | "Absence" | ConstantFin | Aggregate;

export class Callable {
    readonly kind: "Callable" = "Callable";
    readonly type: TypeId;
    readonly site: NodeId;
    readonly creator: uint32 | null;
    readonly environment: uint32 | null;

    constructor(type: TypeId, site: NodeId, creator: uint32 | null, environment: uint32 | null) {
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
    readonly kind: "Error" = "Error";
    readonly type: TypeId;
    readonly reason: EvaluationFault;
    readonly text: string | null;
    origin: FailureOrigin | null = null;

    constructor(type: TypeId, reason: EvaluationFault, text: string | null) {
        this.type = type;
        this.reason = reason;
        this.text = text;
    }
}

export class InterfaceValue implements SlotOwner {
    readonly kind = "Interface";
    readonly type: TypeId;
    readonly payload: Aggregate;
    readonly witness: uint32;

    constructor(type: TypeId, payload: Aggregate, witness: uint32) {
        this.type = type;
        this.payload = payload;
        this.witness = witness;
    }

    read(position: uint32): InterfaceValue {
        if (position !== 0) throw new Error("Invalid interface view");
        return this;
    }

    write(): void { throw new Error("Read-only interface view"); }
}

export type RuntimeValue = ConstantValue | Callable | LanguageError | InterfaceValue;

export function isConstant(value: RuntimeValue): value is ConstantValue {
    return value === true || value === false || value === "Absence" || (value.kind !== "Callable" && value.kind !== "Error" && value.kind !== "Interface");
}

export function aggregate(value: RuntimeValue): value is Aggregate {
    return value !== true && value !== false && value !== "Absence"
        && (value.kind === "FixedArray" || value.kind === "Nominal");
}
