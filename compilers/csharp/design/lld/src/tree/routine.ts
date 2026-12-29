import { design } from "../../design.js";
import type { Expression } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import type { Line, Statement } from "./statement.js";
import type { Type } from "./type.js";
import { NativeFields } from "./item.js";

/** [lld] Lexical C# block. Children are appended directly by the statement writer. */
export class Block {
    readonly parent: uint32;
    nodes: uint32[];
    constructor(parent: uint32) {
        design();
    }
}

/** [lld] A finished member with C# expressions, blocks and variables. Native suspension storage is separate from the writer's temporary Frame. */
export class Routine {
    readonly method: uint32;
    readonly required: NativeFields;
    executor: string;
    authored: string;
    sourceModule: uint32;
    receiver: uint32 | null;
    constructs: boolean;
    asynchronous: boolean;
    iterator: boolean;
    resumable: boolean;
    fallible: boolean;
    result: Type;
    attributes: Attribute[];
    captures: uint32[];
    inputs: uint32[];
    variables: Variable[];
    expressions: Expression[];
    expressionSites: Line[];
    statements: Statement[];
    sites: Line[];
    blocks: Block[];
    current: uint32;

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

    constructor(method: uint32, result: Type) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    name: string;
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
