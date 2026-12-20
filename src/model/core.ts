import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { TextIndex } from "../platform/text-index.js";

export const coreModule = "tsonic/core";

export type NumericKind = "Int8" | "Int16" | "Int32" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64"
    | "Float32" | "Float64";

export type ConversionRule = "Preserve" | "IntegerModulo" | "RoundInteger" | "TruncateOrFault" | "RoundFloat";

export function floating(kind: NumericKind): boolean {
    return kind === "Float32" || kind === "Float64";
}

export function conversionRule(source: NumericKind, destination: NumericKind): ConversionRule {
    if (source === destination) return "Preserve";
    if (floating(source)) return floating(destination) ? "RoundFloat" : "TruncateOrFault";
    return floating(destination) ? "RoundInteger" : "IntegerModulo";
}

export class Scalar {
    readonly kind: "Scalar" = "Scalar";
    readonly position: uint32;
    readonly name: string;
    readonly domain: NumericKind;

    constructor(position: uint32, name: string, domain: NumericKind) {
        this.position = position;
        this.name = name;
        this.domain = domain;
    }
}

export class CoreCatalog {
    readonly prelude: boolean;
    private names = new TextIndex(0xffff_ffff);
    private declarations = new List<Scalar>();

    constructor(prelude: boolean) {
        this.prelude = prelude;
        this.scalar("int8", "Int8");
        this.scalar("int16", "Int16");
        this.scalar("int32", "Int32");
        this.scalar("int64", "Int64");
        this.scalar("uint8", "UInt8");
        this.scalar("uint16", "UInt16");
        this.scalar("uint32", "UInt32");
        this.scalar("uint64", "UInt64");
        this.scalar("float32", "Float32");
        this.scalar("float64", "Float64");
    }

    private scalar(this: mut<CoreCatalog>, name: string, domain: NumericKind): void {
        const slot = this.names.intern(name);
        if (slot !== this.declarations.count()) throw new Error("Duplicate core declaration");
        this.declarations.append(new Scalar(slot, name, domain));
    }

    count(): uint32 { return this.declarations.count(); }
    at(position: uint32): Scalar { return this.declarations.at(position); }

    lookup(name: string): Scalar | null {
        const slot = this.names.lookup(name);
        return slot === null ? null : this.at(slot);
    }
}
