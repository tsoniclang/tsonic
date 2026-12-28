import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import type { Line, Round, Statement } from "./statement.js";
import type { Type } from "./type.js";

export class Routine {
    immediate: Map<uint32, uint32> | null;
    authored: string;
    receiver: uint32 | null;
    constructs: boolean;
    loops: Map<uint32, uint32>;
    sourceNames: Map<uint32, string>;
    sourceModule: uint32;
    symbol: string | null;
    element: uint32 | null;
    elementBinding: boolean;
    readonly method: uint32;
    result: Type;
    outcome: Type | null;
    iterator: boolean;
    asyncIterator: boolean;
    kept: Set<uint32>;
    nativeSlots: Set<uint32>;
    directIterator: boolean;
    relays: Set<uint32>;
    makers: Map<uint32, Round>;
    attributes: Attribute[];
    flags: uint32[];
    selectors: Set<uint32>;
    selectedCases: Set<string>;
    endPolicies: uint32[];
    savesFailure: boolean;
    collecting: boolean;
    fallible: boolean;
    returns: Set<uint32>;
    lent: Set<uint32>;
    omitted: Set<uint32>;
    directPlaces: Map<uint32, uint32>;
    atBinding: Set<uint32>;
    captures: uint32[];
    cells: Map<uint32, Type>;
    inputs: uint32[];
    slots: Variable[];
    sites: Line[];
    statements: Statement[];

    hasBlock(): boolean { return this.nativeSlots.count !== 0 || this.cells.count !== 0; }

    constructor(method: uint32, result: Type) {
        this.immediate = null;
        this.authored = "";
        this.receiver = null;
        this.constructs = false;
        this.loops = new Map<uint32, uint32>();
        this.sourceNames = new Map<uint32, string>();
        this.sourceModule = 0;
        this.symbol = null;
        this.element = null;
        this.elementBinding = false;
        this.method = method;
        this.result = result;
        this.outcome = null;
        this.iterator = false;
        this.asyncIterator = false;
        this.kept = new Set<uint32>();
        this.nativeSlots = new Set<uint32>();
        this.directIterator = false;
        this.relays = new Set<uint32>();
        this.makers = new Map<uint32, Round>();
        this.attributes = [];
        this.flags = [];
        this.selectors = new Set<uint32>();
        this.selectedCases = new Set<string>();
        this.endPolicies = [];
        this.savesFailure = false;
        this.inputs = [];
        this.collecting = false;
        this.fallible = false;
        this.returns = new Set<uint32>();
        this.lent = new Set<uint32>();
        this.omitted = new Set<uint32>();
        this.directPlaces = new Map<uint32, uint32>();
        this.atBinding = new Set<uint32>();
        this.captures = [];
        this.cells = new Map<uint32, Type>();
        this.slots = [];
        this.sites = [];
        this.statements = [];
    }
}

export class Variable implements ImplicitlyCopyable {
    type: Type;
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
