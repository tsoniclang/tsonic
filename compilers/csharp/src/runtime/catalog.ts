import type { MachineMethod } from "../tree/operator.js";
import type { Transport } from "../tree/binding.js";
import {
    MachineUnit,
    Widening,
    Aggregate,
    Environment,
    TextLiteral,
    TextCall,
    CollectionCall,
    Binary,
    Cast,
    type Expression,
    Invoke,
    Literal,
    NumericCall,
    type Operand,
} from "../tree/expression.js";
import type { Struct } from "../tree/item.js";
import { Raise, If, Loop, Switch, type Condition, Park, Assign, Guard, Try, Extend } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Type } from "../tree/type.js";

export class Runtime {
    blocks: boolean;
    interiors: boolean;
    words: boolean;
    scalarUnits: boolean;
    pointerIdentity: boolean;
    managed: boolean;
    place: boolean;
    foreign: boolean;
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
    addresses: boolean;
    small: boolean;

    constructor() {
        this.blocks = false;
        this.interiors = false;
        this.words = false;
        this.scalarUnits = false;
        this.pointerIdentity = false;
        this.managed = false;
        this.place = false;
        this.foreign = false;
        this.managedArrays = false;
        this.arrays = false;
        this.textArrays = false;
        this.imports = false;
        this.workers = false;
        this.bounded = false;
        this.boundary = false;
        this.tasks = false;
        this.publications = false;
        this.sequences = false;
        this.pending = false;
        this.records = false;
        this.policies = false;
        this.bindings = false;
        this.message = false;
        this.text = false;
        this.format = false;
        this.literals = new Map<uint32, string>();
        this.collections = false;
        this.numbers = false;
        this.faults = false;
        this.objects = false;
        this.addresses = false;
        this.small = false;
    }

    private type(this: mut<Runtime>, type: Type): void {
        if (type.keyword.startsWith("global::Tsonic.Runtime.Block<")) {
            this.blocks = true;
        }
        if (type.keyword.startsWith("global::Tsonic.Runtime.Interior<")) {
            this.interiors = true;
        }
        if (type.keyword.startsWith("global::Tsonic.Runtime.Word<")) {
            this.words = true;
        }
        if (type.keyword === "global::Tsonic.Runtime.ErrorValue") {
            this.message = true;
        }
        if (type.keyword === "global::Tsonic.Runtime.Managed") {
            this.managed = true;
        }
        if (type.keyword === "global::Tsonic.Runtime.Foreign") {
            this.foreign = true;
            this.boundary = true;
            this.addresses = true;
            this.text = true;
        }
        if (type.runner !== "" || type.nestedTask) {
            this.tasks = true;
        }
        if (type.item !== "" || type.nestedSequence) {
            this.sequences = true;
        }
        if (type.keyword === "global::Tsonic.Runtime.Binding" || type.nestedBinding) {
            this.bindings = true;
        }
        if (type.keyword === "global::Tsonic.Runtime.Text") {
            this.text = true;
        }
        if (type.keyword === "global::Tsonic.Runtime.UnionLoan") {
            this.addresses = true;
        }
        if (type.address && type.refReturn.isEmpty()) {
            this.addresses = true;
        }
        if (type.indirect) {
            this.objects = true;
        }
        if (type.block || type.view || type.nestedBlock) {
            this.collections = true;
        }
        if (type.smallElement || type.small()) {
            this.small = true;
        }
    }

    private operand(this: mut<Runtime>, item: Operand): void {
        if (is<Aggregate>(item)) {
            this.type(item.type);
            for (const child of item.items) {
                this.operand(child);
            }
        }
        if (is<TextLiteral>(item)) {
            this.text = true;
            this.literals.set(item.id, item.value);
        }
        if (is<Literal>(item)) {
            this.type(item.type);
        }
    }

    private expression(this: mut<Runtime>, value: Expression): void {
        if (is<MachineUnit>(value)) {
            requireMachine(this, value.method);
            for (const arg of value.arguments) {
                this.operand(arg);
            }
            return;
        }
        this.operands(value);
    }

    private operands(this: mut<Runtime>, value: Expression): void {
        if (is<Widening>(value)) {
            this.operand(value.source);
        }
        if (is<Aggregate>(value)) {
            this.operand(value);
        }
        if (is<Environment>(value)) {
            this.bindings = true;
            for (const field of value.captures) {
                if (field.loan) {
                    this.addresses = true;
                }
            }
        }
        if (is<TextLiteral>(value)) {
            this.operand(value);
        }
        if (is<TextCall>(value) && value.owner === "global::Tsonic.Runtime.ErrorValue") {
            this.message = true;
        }
        if (is<TextCall>(value) && value.owner === "global::Tsonic.Runtime.Text") {
            this.text = true;
            if (value.method === "Concat") {
                this.format = true;
            }
        }
        if (is<CollectionCall>(value)) {
            this.collections = true;
        }
        if (is<Literal>(value)) {
            this.type(value.type);
        }
        if (is<NumericCall>(value) && value.method.name !== "Pow") {
            this.numbers = true;
        }
        if (is<Binary>(value)) {
            if (value.pointerIdentity) {
                this.pointerIdentity = true;
            }
            this.operand(value.left);
            this.operand(value.right);
        }
        if (is<Cast>(value)) {
            if (value.via === "global::System.Int128" || value.via === "global::System.UInt128") {
                this.small = true;
            }
            if (value.truncating) {
                this.numbers = true;
            }
            this.operand(value.value);
        }
        if (is<Invoke>(value) || is<TextCall>(value) || is<CollectionCall>(value)) {
            for (const input of value.arguments) {
                this.operand(input);
            }
        }
    }

    published(this: mut<Runtime>, value: Transport): void {
        if (value.conversion === "Arrays") {
            this.arrays = true;
        }
        if (value.conversion === "TextArrays") {
            this.textArrays = true;
        }
        this.type(value.type);
        this.type(value.scalar);
    }

    include(this: mut<Runtime>, tree: Tree, types: Struct[]): void {
        this.adapters(tree);
        if (this.boundary) {
            this.text = true;
        }
        this.pending = tree.steps.len() !== 0;
        this.policies = tree.policies.len() !== 0;
        for (const item of tree.policies) {
            this.type(item.result);
        }
        for (const data of tree.constants) {
            this.objects = true;
            this.type(data.type);
            this.operand(data.value);
        }
        for (const type of types) {
            if (type.tags.len() !== 0) {
                this.addresses = true;
            }
            if (type.type.retained) {
                this.records = true;
            }
            for (const field of type.fields) {
                this.type(field);
            }
        }
        for (const method of tree.methods) {
            if (method.kept.len() !== 0) {
                this.addresses = true;
            }
            if (method.fallible) {
                this.faults = true;
            }
            this.type(method.result);
            const outcome = method.outcome;
            if (outcome !== null) {
                this.type(outcome);
            }
            for (const slot of method.slots) {
                this.type(slot.type);
            }
            for (const item of method.nodes) {
                if (is<Raise>(item) || (is<Try>(item) && item.handler !== null)) {
                    this.message = true;
                    this.text = true;
                }
                if (is<Try>(item) || is<Guard>(item)) {
                    this.faults = true;
                }
                if (is<Park>(item)) {
                    const input: borrow<Operand | null> = item.item;
                    if (input !== null) {
                        this.operand(input);
                    }
                }
                if (is<Extend>(item) && item.text) {
                    this.format = true;
                }
                if (is<Assign>(item)) {
                    this.expression(item.value);
                }
                if (is<If>(item) && !is<Condition>(item.test)) {
                    this.expression(item.test);
                }
                if (is<Loop>(item) && item.test !== null) {
                    this.expression(item.test);
                }
                if (is<Switch>(item)) {
                    this.operand(item.subject);
                }
            }
        }
    }

    private adapters(this: mut<Runtime>, tree: Tree): void {
        for (const row of tree.adapters) {
            for (const item of row.outputs) {
                this.type(item.transport.scalar);
                if (item.transport.scalar.keyword === "global::Tsonic.Runtime.Text") {
                    this.boundary = true;
                }
            }
            if (!row.operation.isEmpty()) {
                if (row.operation === "Suspend" || row.operation === "Background") {
                    this.tasks = true;
                }
                if (row.operation === "HostFault" || row.operation === "ClaimFault") {
                    this.message = true;
                }
            } else if (row.result.type.runner !== "" && row.result.type.item === "") {
                this.imports = true;
                this.boundary = true;
            }
            if (row.result.conversion === "ManagedArrays") {
                this.managedArrays = true;
                this.managed = true;
            }
            if (row.result.conversion === "Arrays") {
                this.arrays = true;
            }
            if (row.result.conversion === "TextArrays") {
                this.textArrays = true;
            }
            this.type(row.result.type);
            this.type(row.result.scalar);
            const part = row.result.taskPart;
            if (part !== null) {
                this.type(part);
            }
            if (row.result.scalar.keyword === "global::Tsonic.Runtime.Text" || row.fails) {
                this.boundary = true;
            }
            for (const input of row.inputs) {
                if (input.conversion === "Fresh" || input.conversion === "Receiver") {
                    this.bounded = true;
                    this.foreign = true;
                    if (input.conversion === "Receiver") {
                        this.tasks = true;
                        this.workers = true;
                    }
                }
                if (input.conversion === "ManagedArrays") {
                    this.managedArrays = true;
                }
                if (input.conversion === "Exception") {
                    this.message = true;
                }
                if (input.conversion === "Arrays" || input.conversion === "ByteInput") {
                    this.arrays = true;
                }
                if (input.conversion === "TextArrays") {
                    this.textArrays = true;
                }
                this.type(input.type);
                this.type(input.scalar);
                if (input.scalar.keyword === "global::Tsonic.Runtime.Text") {
                    this.boundary = true;
                }
            }
        }
    }
}

export function requireMachine(used: mut<Runtime>, method: MachineMethod): void {
    if (method.owner === "Place") {
        used.place = true;
    } else if (method.owner === "Block") {
        used.blocks = true;
    } else if (method.owner === "Interior") {
        used.interiors = true;
        if (method.name === "Open") {
            used.place = true;
        }
    } else if (method.owner === "Word") {
        used.words = true;
    } else if (method.owner === "Scalar") {
        if (method.name !== "CharCode") {
            used.scalarUnits = true;
        }
    } else if (method.owner === "ErrorValue") {
        used.message = true;
    }
}
