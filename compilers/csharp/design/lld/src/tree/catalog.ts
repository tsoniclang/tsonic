import { design } from "../../design.js";
import type { MachineMethod } from "./operator.js";
import type { Transport } from "./binding.js";
import type { Struct } from "./item.js";
import type { Adapter } from "./binding.js";
import type { Expression, Operand } from "./expression.js";
import type { Type } from "./type.js";
import type { Statement } from "./statement.js";

export class Runtime {
    blocks: boolean;
    interiors: boolean;
    words: boolean;
    scalarUnits: boolean;
    pointerIdentity: boolean;
    managed: boolean;
    place: boolean;
    foreign: boolean;
    foreignValue: boolean;
    managedArrays: boolean;
    arrays: boolean;
    textArrays: boolean;
    imports: boolean;
    workers: boolean;
    bounded: boolean;
    boundary: boolean;
    tasks: boolean;
    publications: boolean;
    sequences: boolean;
    pending: boolean;
    records: boolean;
    policies: boolean;
    bindings: boolean;
    message: boolean;
    text: boolean;
    format: boolean;
    literals: Map<uint32, string>;
    collections: boolean;
    numbers: boolean;
    faults: boolean;
    objects: boolean;
    /** [lld] A scoped join of readonly locations in this program requires storage/Ref.cs. */
    readJoin: boolean;
    addresses: boolean;
    small: boolean;

    constructor() {
        design();
    }

    published(this: mut<Runtime>, value: Transport): void {
        design();
    }

    type(this: mut<Runtime>, type: Type): void {
        design();
    }

    expression(this: mut<Runtime>, value: Expression): void {
        design();
    }

    constant(this: mut<Runtime>, type: Type, value: Operand): void {
        design();
    }

    declaration(this: mut<Runtime>, item: Struct): void {
        design();
    }

    statement(this: mut<Runtime>, item: Statement): void {
        design();
    }

    /** [lld] Register the required support of a single accepted adapter before ownership passes to the module. */
    adapter(this: mut<Runtime>, row: Adapter): void {
        design();
    }
}

export function requireMachine(used: mut<Runtime>, method: MachineMethod): void {
    design();
}
