import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import type { Statement } from "./statement.js";
import type { Type } from "./type.js";

export class Routine {
    immediate: Map<uint32, uint32> | null;
    sourceModule: uint32;
    symbol: string | null;
    element: uint32 | null;
    elementBinding: boolean;
    readonly method: uint32;
    readonly result: Type;
    outcome: Type | null;
    iterator: boolean;
    directIterator: boolean;
    localLoops: Map<uint32, uint32>;
    attributes: Attribute[];
    flags: uint32[];
    selectors: uint32[];
    collecting: boolean;
    fallible: boolean;
    returns: Set<uint32>;
    lent: Set<uint32>;
    omitted: Set<uint32>;
    directPlaces: Map<uint32, uint32>;
    atBinding: Set<uint32>;
    captures: uint32[];
    environments: uint32[];
    inputs: uint32[];
    slots: Variable[];
    statements: Statement[];

    constructor(method: uint32, result: Type) {
        this.immediate = null;
        this.sourceModule = 0;
        this.symbol = null;
        this.element = null;
        this.elementBinding = false;
        this.method = method;
        this.result = result;
        this.outcome = null;
        this.iterator = false;
        this.directIterator = false;
        this.localLoops = new Map<uint32, uint32>();
        this.attributes = [];
        this.flags = [];
        this.selectors = [];
        this.inputs = [];
        this.collecting = false;
        this.fallible = false;
        this.returns = new Set<uint32>();
        this.lent = new Set<uint32>();
        this.omitted = new Set<uint32>();
        this.directPlaces = new Map<uint32, uint32>();
        this.atBinding = new Set<uint32>();
        this.captures = [];
        this.environments = [];
        this.slots = [];
        this.statements = [];
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly type: Type;
    readonly mode: string;
    captured: boolean;
    readonly scope: uint32;

    constructor(type: Type, mode: string, scope: uint32) {
        this.type = type;
        this.mode = mode;
        this.scope = scope;
        this.captured = false;
    }

    storage(scope: uint32): boolean { return !this.captured && this.scope === scope && this.mode === "" && this.type.storage(); }
}
