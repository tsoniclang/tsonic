import { design } from "../../design.js";
import type { Expression } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import {
    Line,
    type Round,
    type Statement,
    type IfFlag,
    type When,
    type SelectCase,
    type RememberFailure,
    type IfReleaseFailed,
    type IfEnded,
} from "./statement.js";
import type { Type } from "./type.js";

export class Block {
    readonly parent: uint32;
    nodes: uint32[];
    work: boolean;
    replacesFailure: boolean;
    yieldsItem: boolean;
    terminal: boolean;
    constructor(parent: uint32) {
        design();
    }
}

export class LoopScope {
    readonly mark: uint32;
    readonly step: boolean;
    stepping: boolean;
    readonly switches: uint32;
    constructor(mark: uint32, step: boolean, switches: uint32) {
        design();
    }
}

export class Routine {
    executor: string;
    readyPairs: Map<uint32, uint32>;
    inlineBody: boolean;
    consumesEnvironment: boolean;
    authored: string;
    receiver: uint32 | null;
    onlyReady: boolean;
    aliases: Map<uint32, uint32>;
    constructs: boolean;
    scalarChoice: boolean;
    switches: uint32;
    loops: LoopScope[];
    crossings: Set<string>;
    finishes: Set<uint32>;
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
    atBinding: Set<uint32>;
    captures: uint32[];
    cells: Map<uint32, Type>;
    stackEnvironment: boolean;
    inputs: uint32[];
    slots: Variable[];
    sites: Line[];
    nodes: Statement[];
    blocks: Block[];
    current: uint32;
    catches: uint32;
    caughtYield: boolean;

    add(this: mut<Routine>, item: owned<Statement>): void {
        design();
    }

    child(this: mut<Routine>): uint32 {
        design();
    }

    enter(this: mut<Routine>, child: uint32): void {
        design();
    }

    leave(this: mut<Routine>): void {
        design();
    }

    requireExit(this: mut<Routine>): void {
        design();
    }

    branch(
        this: mut<Routine>,
        test: owned<Expression | IfFlag | When | SelectCase>,
        yes: uint32,
        no: uint32 | null,
    ): void {
        design();
    }

    conditional(this: mut<Routine>, test: RememberFailure | IfReleaseFailed | IfEnded): void {
        design();
    }

    hasBlock(): boolean {
        design();
    }

    constructor(method: uint32, result: Type) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    type: Type;
    optional: string;
    readonly mode: string;
    captured: boolean;
    readonly scope: uint32;

    constructor(type: Type, mode: string, scope: uint32) {
        design();
    }

    storage(scope: uint32): boolean {
        design();
    }
}
