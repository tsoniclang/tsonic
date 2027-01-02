import type { MachineMethod } from "./operator.js";
import type { Transport } from "./binding.js";
import {
    MachineUnit,
    Widening,
    Aggregate,
    Environment,
    Syntax,
    TextCall,
    CollectionCall,
    Binary,
    Cast,
    type Expression,
    Invoke,
    Literal,
    NumericCall,
    type Operand,
} from "./expression.js";
import type { Struct } from "./item.js";
import { Raise, Try, type Statement } from "./statement.js";
import type { Adapter } from "./binding.js";
import type { Type } from "./type.js";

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
    answers: boolean;
    bindings: boolean;
    functions: boolean;
    message: boolean;
    scalarReader: boolean;
    format: boolean;
    collections: boolean;
    // A list on the heap whose type has its length.
    longLists: boolean;
    // A union whose struct is an argument.
    variants: boolean;
    numbers: boolean;
    faults: boolean;
    objects: boolean;
    readJoin: boolean;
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
        this.foreignValue = false;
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
        this.answers = false;
        this.bindings = false;
        this.functions = false;
        this.message = false;
        this.scalarReader = false;
        this.format = false;
        this.collections = false;
        this.longLists = false;
        this.variants = false;
        this.numbers = false;
        this.faults = false;
        this.objects = false;
        this.readJoin = false;
        this.addresses = false;
        this.small = false;
    }

    type(this: mut<Runtime>, type: Type): void {
        this.blocks = this.blocks || type.memoryBlock;
        this.interiors = this.interiors || type.cellPlace;
        this.words = this.words || type.atomicWord;
        if (type.optional || type.lentOptional || type.nestedMaybe) {
            this.answers = true;
        }
        if (type.failure) {
            this.message = true;
        }
        if (type.keyword === "object" || type.keyword === "object?") {
            this.managed = true;
        }
        if (type.foreignValue) {
            this.foreignValue = true;
            this.boundary = true;
        } else if (type.foreign()) {
            this.foreign = true;
            this.boundary = true;
            this.addresses = true;
        }
        if (type.runner !== "" || type.nestedTask) {
            this.tasks = true;
        }
        if (type.item !== "" || type.nestedSequence) {
            this.sequences = true;
        }
        if (type.callable || type.nestedCallable) {
            this.functions = true;
        }
        if ((type.binding && !type.callable) || type.nestedBinding) {
            this.bindings = true;
        }
        if (type.unionLoan) {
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
        if (is<Literal>(item)) {
            this.type(item.type);
        }
    }

    expression(this: mut<Runtime>, value: Expression): void {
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
            this.functions = true;
        }
        if (is<Syntax>(value) && value.qualifier === "global::Tsonic.Runtime.StringScalars") {
            this.scalarReader = true;
        }
        if (is<TextCall>(value)) {
            for (const format of value.formats) {
                if (!format.isEmpty()) {
                    this.format = true;
                }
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
                this.faults = true;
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
        if (value.scalar.keyword === "string" || value.conversion === "TextArrays") {
            this.boundary = true;
        }
        if (value.conversion === "TextArrays") {
            this.textArrays = true;
        }
        this.type(value.type);
        this.type(value.scalar);
    }

    constant(this: mut<Runtime>, type: Type, value: Operand): void {
        this.objects = true;
        this.type(type);
        this.operand(value);
    }

    declaration(this: mut<Runtime>, item: Struct): void {
        if (item.tags.len() !== 0) {
            this.addresses = true;
        }
        if (item.type.retained) {
            this.records = true;
        }
        if (!item.constraints.isEmpty()) {
            this.answers = true;
        }
        for (const field of item.fields) {
            this.type(field);
        }
    }

    statement(this: mut<Runtime>, item: Statement): void {
        if (is<Raise>(item) || (is<Try>(item) && item.handler !== null)) {
            this.message = true;
        }
        if (is<Try>(item)) {
            this.faults = true;
        }
    }

    adapter(this: mut<Runtime>, row: Adapter): void {
        for (const item of row.outputs) {
            this.type(item.transport.scalar);
            if (item.transport.scalar.keyword === "string") {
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
        if (row.result.scalar.keyword === "string" || row.fails) {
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
            if (input.scalar.keyword === "string") {
                this.boundary = true;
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
