import {
    DirectField,
    type FieldStorage,
    type LaunchAction,
    type ArmAction,
    type ForeignAccess,
    type Adjustment,
} from "./choices.js";
import type { Block } from "./block.js";
import type { Growth, MachineElement } from "./instruction.js";
import {
    Interior,
    type MachineOp,
    ReplaceValue,
    Storage,
    interiorAccess,
    interiorInspect,
    storageEdit,
    storageEnd,
    storageRead,
    storageSlide,
    storageTake,
    storageTransfer,
} from "@core/operations/machine";
import type { Arity, ArrowForm, Parameter, Type } from "./type.js";
import type { RoutineName } from "./routine.js";
import { type owned, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Character, Literal } from "./literal.js";
import type { BinaryOperator } from "./operator.js";
import type { Run } from "./run.js";
import type { Id } from "@base/identity/id";

// The caller must supply this exact grant. The machine entry checks
// extents. It cannot prove initialization, ownership or exclusion.
function machinePremise(op: MachineOp): string | null {
    if (is<Interior>(op)) {
        if (interiorAccess.same(op.action)) {
            return "exclusive cell loan";
        }
        if (interiorInspect.same(op.action)) {
            return "cell loan excludes writers";
        }
    } else if (is<Storage>(op)) {
        const action = op.action;
        if (storageRead.same(action)) {
            return "slot live and stable for this loan";
        }
        if (storageEdit.same(action)) {
            return "slot live and exclusive for this loan";
        }
        if (storageTake.same(action) || storageEnd.same(action)) {
            return "live slot becomes empty after the last loan";
        }
        if (storageTransfer.same(action)) {
            return "disjoint live source and empty destination";
        }
        if (storageSlide.same(action)) {
            return "live source and vacant destination outside overlap";
        }
    }
    return null;
}

export class Instruction implements ImplicitlyCopyable {
    readonly operation: MachineOp;
    readonly premise: string | null;
    readonly inputs: Run<Expression>;
    readonly element: MachineElement;
    readonly growth: Growth | null;

    constructor(operation: MachineOp, inputs: Run<Expression>, element: MachineElement, growth: Growth | null) {
        this.premise = machinePremise(operation);
        this.operation = operation;
        this.inputs = inputs;
        this.element = element;
        this.growth = growth;
    }

    // Rust warns where nobody takes the value that a replacement gives back.
    mustUse(): boolean {
        return is<ReplaceValue>(this.operation);
    }
}

export class PendingPart implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly payload: Id<Binding> | null;
    constructor(label: uint32, payload: Id<Binding> | null) {
        this.label = label;
        this.payload = payload;
    }
}

export class Variable implements ImplicitlyCopyable {
    ordinal: uint32;
    take: boolean;
    write: boolean;
    readonly name: Id<Binding>;
    constructor(name: Id<Binding>) {
        this.ordinal = 0;
        this.take = false;
        this.write = false;
        this.name = name;
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly left: Id<Expression>;
    readonly operator: BinaryOperator;
    readonly right: Id<Expression>;
    constructor(left: Id<Expression>, operator: BinaryOperator, right: Id<Expression>) {
        this.left = left;
        this.operator = operator;
        this.right = right;
    }
}
export class Negated implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        this.value = value;
    }
}
export class CurrentOwner implements ImplicitlyCopyable {}
export class Invoke implements ImplicitlyCopyable {
    receiverSyntax: boolean;
    unit: boolean;
    actuals: Run<Type> | null;
    ownerActuals: Run<Type> | CurrentOwner | null;
    readonly item: RoutineName;
    readonly fails: boolean | null;
    readonly inputs: Run<Expression>;
    constructor(item: RoutineName, inputs: Run<Expression>, fails: boolean | null) {
        this.actuals = null;
        this.ownerActuals = null;
        this.unit = false;
        this.fails = fails;
        this.item = item;
        this.receiverSyntax = item.method;
        this.inputs = inputs;
    }
}
export class ByteStep implements ImplicitlyCopyable {
    readonly text: Id<Binding>;
    readonly offset: Id<Expression>;
    readonly previous: boolean;
    readonly code: boolean;
    constructor(text: Id<Binding>, offset: Id<Expression>, previous: boolean, code: boolean) {
        this.text = text;
        this.offset = offset;
        this.previous = previous;
        this.code = code;
    }
}
export class TextValue implements ImplicitlyCopyable {
    readonly text: string;
    readonly ownedText: boolean;
    constructor(text: owned<string>, ownedText: boolean) {
        this.text = text;
        this.ownedText = ownedText;
    }
}
export class AtomicMethod implements ImplicitlyCopyable {
    readonly name: string;
    readonly inputs: Run<Expression>;
    readonly success: string;
    readonly failure: string | null;
    readonly pointer: boolean;
    constructor(
        name: owned<string>,
        inputs: Run<Expression>,
        success: owned<string>,
        failure: owned<string | null>,
        pointer: boolean,
    ) {
        this.name = name;
        this.inputs = inputs;
        this.success = success;
        this.failure = failure;
        this.pointer = pointer;
    }
}

export class Builtin implements ImplicitlyCopyable {
    qualification: Type | null;
    readonly path: string;
    readonly inputs: Run<Expression>;
    readonly propagate: boolean;
    convertFailure: boolean;
    typedIntegers: boolean;
    constructor(path: owned<string>, inputs: Run<Expression>, propagate: boolean) {
        this.convertFailure = false;
        this.typedIntegers = false;
        this.qualification = null;
        this.path = path;
        this.inputs = inputs;
        this.propagate = propagate;
    }
}

export class Cloned implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly method: string;
    constructor(value: Id<Expression>, method: owned<string>) {
        this.value = value;
        this.method = method;
    }
}

// A zero bound means the UTF-8 length is available from the prepared text.
export class TemplatePart implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly bound: uint32;
    constructor(value: Id<Expression>, bound: uint32) {
        this.value = value;
        this.bound = bound;
    }
}

export class Template implements ImplicitlyCopyable {
    readonly parts: Run<TemplatePart>;
    constructor(parts: Run<TemplatePart>) {
        this.parts = parts;
    }
}

export class Address implements ImplicitlyCopyable {
    readonly place: Id<Expression>;
    readonly mutable: boolean;
    readonly reference: boolean;
    constructor(place: Id<Expression>, mutable: boolean, reference: boolean) {
        this.place = place;
        this.mutable = mutable;
        this.reference = reference;
    }
}

export class Load implements ImplicitlyCopyable {
    readonly pointer: Id<Expression>;
    readonly safe: boolean;
    constructor(pointer: Id<Expression>, safe: boolean) {
        this.pointer = pointer;
        this.safe = safe;
    }
}

export class Element implements ImplicitlyCopyable {
    packed: boolean;
    readonly list: Id<Expression>;
    readonly index: Id<Expression>;
    readonly fixed: boolean;
    constructor(list: Id<Expression>, index: Id<Expression>, fixed: boolean) {
        this.fixed = fixed;
        this.packed = false;
        this.list = list;
        this.index = index;
    }
}

export class Vector implements ImplicitlyCopyable {
    readonly elements: Run<Expression>;
    readonly fixed: boolean;
    constructor(elements: Run<Expression>, fixed: boolean) {
        this.elements = elements;
        this.fixed = fixed;
    }
}

export class Cast implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly type: string;
    constructor(value: Id<Expression>, type: owned<string>) {
        this.value = value;
        this.type = type;
    }
}

export class Presence implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly present: boolean;

    constructor(value: Id<Expression>, present: boolean) {
        this.value = value;
        this.present = present;
    }
}

export class Method implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly name: string;
    constructor(value: Id<Expression>, name: owned<string>) {
        this.value = value;
        this.name = name;
    }
}

export class Minus implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class Field implements ImplicitlyCopyable {
    // Form of a native field whose stored type differs from the source type.
    storage: FieldStorage;
    // The struct of this field, for a pattern below an arm of a union.
    structure: string | null;
    readonly object: Id<Expression>;
    readonly name: string;
    constructor(object: Id<Expression>, name: owned<string>) {
        this.structure = null;
        this.storage = new DirectField();
        this.object = object;
        this.name = name;
    }
}

export class Initializer implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Expression>;
    constructor(name: owned<string>, value: Id<Expression>) {
        this.name = name;
        this.value = value;
    }
}

export class ObjectValue implements ImplicitlyCopyable {
    readonly name: string;
    readonly fields: Run<Initializer>;
    readonly identity: boolean;
    readonly marker: string | null;
    readonly actuals: Run<Type> | null;
    constructor(
        name: owned<string>,
        fields: Run<Initializer>,
        identity: boolean,
        marker: owned<string | null>,
        actuals: Run<Type> | null,
    ) {
        this.identity = identity;
        this.marker = marker;
        this.actuals = actuals;
        this.name = name;
        this.fields = fields;
    }
}

export class Receiver implements ImplicitlyCopyable {
    readonly step: boolean;
    constructor(step: boolean) {
        this.step = step;
    }
}

export class Filled implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly count: uint32;
    readonly changes: Run<Initializer>;

    constructor(value: Id<Expression>, count: uint32, changes: Run<Initializer>) {
        this.value = value;
        this.count = count;
        this.changes = changes;
    }
}

export class Completion implements ImplicitlyCopyable {
    readonly slot: Id<Binding>;
    readonly close: string | null;
    constructor(slot: Id<Binding>, close: owned<string | null>) {
        this.slot = slot;
        this.close = close;
    }
}

export class Launch implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly release: uint32;
    readonly action: LaunchAction;
    readonly completion: Completion | null;
    readonly fallibleProducer: boolean;

    constructor(
        value: Id<Expression>,
        release: uint32,
        action: LaunchAction,
        completion: Completion | null,
        fallibleProducer: boolean,
    ) {
        this.fallibleProducer = fallibleProducer;
        this.completion = completion;
        this.value = value;
        this.release = release;
        this.action = action;
    }
}

export class Global implements ImplicitlyCopyable {
    qualification: Type | null;
    readonly path: string;
    readonly lazy: boolean;
    constructor(path: owned<string>, lazy: boolean) {
        this.qualification = null;
        this.lazy = lazy;
        this.path = path;
    }
}

export class RuntimeOperation implements ImplicitlyCopyable {
    readonly key: string;
    readonly inputs: Run<Parameter>;
    readonly element: Type | null;
    readonly zero: Id<Expression> | null;
    constructor(key: owned<string>, inputs: Run<Parameter>, element: Type | null, zero: Id<Expression> | null) {
        this.zero = zero;
        this.key = key;
        this.inputs = inputs;
        this.element = element;
    }
}

export type Expression =
    | Fallible
    | IfValue
    | Chosen
    | TailValue
    | Absurd
    | Excluded
    | Grown
    | Truth
    | Instruction
    | ByteStep
    | RuntimeOperation
    | Part
    | Callback
    | Converted
    | Tuple
    | NativeField
    | Global
    | Adapt
    | JobValue
    | Launch
    | Common
    | Dispatch
    | Captured
    | FunctionValue
    | Indirect
    | Remap
    | UnionView
    | Matches
    | Extract
    | Optional
    | Payload
    | Filled
    | Foreign
    | NativeResult
    | Receiver
    | Field
    | ObjectValue
    | Cast
    | Minus
    | Presence
    | Method
    | Address
    | Load
    | Element
    | Vector
    | Template
    | Character
    | TextValue
    | AtomicMethod
    | Builtin
    | Cloned
    | Literal
    | PendingPart
    | Variable
    | Binary
    | Negated
    | Invoke;

// A function value of any origin as the job of a scope.
export class JobValue implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly form: ArrowForm;
    readonly worker: RoutineName | null;
    readonly fails: boolean;
    constructor(value: Id<Expression>, form: ArrowForm, worker: RoutineName | null, fails: boolean) {
        this.value = value;
        this.form = form;
        this.worker = worker;
        this.fails = fails;
    }
}

export class Adapt implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly form: Adjustment | ArrowForm;
    constructor(value: Id<Expression>, form: Adjustment | ArrowForm) {
        this.value = value;
        this.form = form;
    }
}

export class ForeignName implements ImplicitlyCopyable {
    readonly path: string;
    readonly actuals: Run<Type>;
    readonly access: ForeignAccess;

    constructor(path: owned<string>, actuals: Run<Type>, access: ForeignAccess) {
        this.access = access;
        this.path = path;
        this.actuals = actuals;
    }
}

export class Foreign implements ImplicitlyCopyable {
    readonly worker: ArrowForm | null;
    readonly target: ForeignName;
    readonly inputs: Run<Expression>;
    readonly premise: string | null;
    constructor(target: ForeignName, inputs: Run<Expression>, premise: owned<string | null>, worker: ArrowForm | null) {
        this.worker = worker;
        this.premise = premise;
        this.target = target;
        this.inputs = inputs;
    }
}

export class NativeResult implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly error: string;
    constructor(value: Id<Expression>, error: owned<string>) {
        this.value = value;
        this.error = error;
    }
}

export class Optional implements ImplicitlyCopyable {
    // The payload type, where Rust cannot take it from the value: a box of a class that stands for an interface.
    payload: Id<Type> | null;
    readonly value: Id<Expression> | null;
    constructor(value: Id<Expression> | null) {
        this.payload = null;
        this.value = value;
    }
}

export class Payload implements ImplicitlyCopyable {
    readonly owner: Id<Expression>;
    readonly write: boolean;
    readonly boxed: boolean;
    readonly word: string;
    constructor(owner: Id<Expression>, write: boolean, boxed: boolean, word: owned<string>) {
        this.word = word;
        this.boxed = boxed;
        this.owner = owner;
        this.write = write;
    }
}

export class VariantPath implements ImplicitlyCopyable {
    readonly path: string;
    readonly optional: boolean;

    readonly word: string;
    constructor(path: owned<string>, optional: boolean, word: owned<string>) {
        this.word = word;
        this.path = path;
        this.optional = optional;
    }
}

export class Matches implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly tags: Run<VariantPath> | boolean;

    constructor(value: Id<Expression>, tags: Run<VariantPath> | boolean) {
        this.value = value;
        this.tags = tags;
    }
}

export class Extract implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly tag: VariantPath;
    readonly write: boolean;
    readonly consume: boolean;
    readonly boxed: boolean;
    constructor(value: Id<Expression>, tag: VariantPath, write: boolean, consume: boolean, boxed: boolean) {
        this.boxed = boxed;
        this.value = value;
        this.tag = tag;
        this.write = write;
        this.consume = consume;
    }
}

// Each pair of tags maps one source arm to the corresponding destination.
export class Mapping implements ImplicitlyCopyable {
    readonly source: VariantPath;
    readonly target: VariantPath;
    readonly action: ArmAction;
    constructor(source: VariantPath, target: VariantPath, action: ArmAction) {
        this.source = source;
        this.target = target;
        this.action = action;
    }
}

export class Remap implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly mappings: Run<Mapping>;
    readonly reference: boolean;
    readonly partial: boolean;

    constructor(value: Id<Expression>, mappings: Run<Mapping>, reference: boolean, partial: boolean) {
        this.reference = reference;
        this.partial = partial;
        this.value = value;
        this.mappings = mappings;
    }
}

// The read view of a union. The method beside the union holds the arms of this conversion.
export class UnionView implements ImplicitlyCopyable {
    readonly source: string;
    readonly method: string;
    readonly optional: boolean;
    readonly arms: Remap;

    constructor(source: owned<string>, method: owned<string>, optional: boolean, arms: Remap) {
        this.source = source;
        this.method = method;
        this.optional = optional;
        this.arms = arms;
    }
}

export class TaskStart implements ImplicitlyCopyable {
    readonly release: uint32;

    readonly caller: boolean;
    constructor(release: uint32, caller: boolean) {
        this.caller = caller;
        this.release = release;
    }
}

export class FunctionValue implements ImplicitlyCopyable {
    actuals: Run<Type> | null;
    readonly alias: string;
    readonly path: string;
    readonly arity: Arity;
    readonly effect: boolean | TaskStart;
    readonly form: ArrowForm;
    constructor(alias: owned<string>, path: owned<string>, arity: Arity, effect: boolean | TaskStart, form: ArrowForm) {
        this.form = form;
        this.actuals = null;
        this.alias = alias;
        this.path = path;
        this.arity = arity;
        this.effect = effect;
    }
}

export class Indirect implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;
    readonly fails: boolean | null;

    form: ArrowForm | null;
    // The callee is a shared loan of a value whose type also has changing functions.
    reads: boolean;
    constructor(callee: Id<Expression>, inputs: Run<Expression>, fails: boolean | null) {
        this.reads = false;
        this.form = null;
        this.callee = callee;
        this.inputs = inputs;
        this.fails = fails;
    }
}

export class Captured implements ImplicitlyCopyable {
    readonly entry: FunctionValue;
    readonly name: string;
    readonly object: Id<Expression>;
    readonly local: boolean;

    constructor(entry: FunctionValue, name: owned<string>, object: Id<Expression>, local: boolean) {
        this.entry = entry;
        this.name = name;
        this.object = object;
        this.local = local;
    }
}

export class ClosureCase implements ImplicitlyCopyable {
    readonly entry: FunctionValue;
    readonly name: string;
    readonly local: boolean;
    readonly borrowed: boolean;
    mutates: boolean;
    constructor(entry: FunctionValue, name: owned<string>, local: boolean, borrowed: boolean) {
        this.mutates = false;
        this.entry = entry;
        this.name = name;
        this.local = local;
        this.borrowed = borrowed;
    }
}

export class Dispatch implements ImplicitlyCopyable {
    trait: string | null;
    readonly method: string;
    readonly inputs: Run<Expression>;
    readonly fails: boolean | null;
    constructor(method: owned<string>, inputs: Run<Expression>, fails: boolean | null) {
        this.trait = null;
        this.method = method;
        this.inputs = inputs;
        this.fails = fails;
    }
}

export class Projection implements ImplicitlyCopyable {
    readonly tag: VariantPath;
    readonly boxed: boolean;
    readonly name: string;
    readonly structure: string | null;

    constructor(tag: VariantPath, boxed: boolean, name: owned<string>, structure: owned<string | null>) {
        this.structure = structure;
        this.tag = tag;
        this.boxed = boxed;
        this.name = name;
    }
}

export class Common implements ImplicitlyCopyable {
    readonly owner: Id<Expression>;
    readonly fields: Run<Projection>;
    readonly write: boolean;

    readonly exhaustive: boolean;

    constructor(owner: Id<Expression>, fields: Run<Projection>, write: boolean, exhaustive: boolean) {
        this.exhaustive = exhaustive;
        this.owner = owner;
        this.fields = fields;
        this.write = write;
    }
}

// Bind a native value once before projecting its parts or mapping its elements.
export class Converted implements ImplicitlyCopyable {
    readonly source: Id<Expression>;
    readonly local: Id<Binding>;
    readonly container: string;
    readonly body: Id<Expression>;

    readonly close: string | null;
    constructor(
        source: Id<Expression>,
        local: Id<Binding>,
        container: owned<string>,
        body: Id<Expression>,
        close: owned<string | null>,
    ) {
        this.close = close;
        this.source = source;
        this.local = local;
        this.container = container;
        this.body = body;
    }
}

export class Tuple implements ImplicitlyCopyable {
    readonly parts: Run<Expression>;
    constructor(parts: Run<Expression>) {
        this.parts = parts;
    }
}

export class NativeField implements ImplicitlyCopyable {
    readonly source: Id<Expression>;
    readonly position: uint32;
    readonly range: boolean;
    constructor(source: Id<Expression>, position: uint32, range: boolean) {
        this.source = source;
        this.position = position;
        this.range = range;
    }
}

export class Callback implements ImplicitlyCopyable {
    retainExecutor: boolean;
    // The last input is a loan of the executor that the native caller supplies.
    suppliedExecutor: boolean;
    // The end of the kept function needs the executor.
    endExecutor: boolean;
    readonly source: Id<Expression>;
    readonly local: Id<Binding>;
    readonly inputs: Run<Binding>;
    readonly result: Id<Expression>;
    readonly held: boolean;
    constructor(
        source: Id<Expression>,
        local: Id<Binding>,
        inputs: Run<Binding>,
        result: Id<Expression>,
        held: boolean,
    ) {
        this.source = source;
        this.local = local;
        this.inputs = inputs;
        this.result = result;
        this.retainExecutor = false;
        this.suppliedExecutor = false;
        this.endExecutor = false;
        this.held = held;
    }
}

// During construction the fields are separately owned until the first
// checked use of the complete value. A join consumes each field once.
export class Part implements ImplicitlyCopyable {
    readonly whole: boolean;
    readonly owner: Id<Binding>;
    readonly local: Id<Binding>;
    readonly name: string;
    readonly write: boolean;
    // The struct of this field, for the pattern into the assembled value.
    structure: string | null;
    // An end consumes this field.
    taken: boolean;
    constructor(owner: Id<Binding>, local: Id<Binding>, name: owned<string>, write: boolean, whole: boolean) {
        this.taken = false;
        this.structure = null;
        this.whole = whole;
        this.owner = owner;
        this.local = local;
        this.name = name;
        this.write = write;
    }
}

export class Excluded implements ImplicitlyCopyable {}

// The place of the store already holds the first part of this value. The calls append the rest, and stand where the store would.
export class Grown implements ImplicitlyCopyable {
    readonly calls: Run<Expression>;

    constructor(calls: Run<Expression>) {
        this.calls = calls;
    }
}

export class Absurd implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

export class Truth implements ImplicitlyCopyable {
    readonly value: boolean;
    constructor(value: boolean) {
        this.value = value;
    }
}

export class TailValue implements ImplicitlyCopyable {
    readonly before: Block;
    readonly value: Id<Expression>;
    constructor(before: Block, value: Id<Expression>) {
        this.before = before;
        this.value = value;
    }
}

// The payload that the enclosing choice has matched.
export class Chosen implements ImplicitlyCopyable {}

export class IfValue implements ImplicitlyCopyable {
    // What stands for a matched payload, when it is not the payload itself.
    applied: Id<Expression> | null;
    keepOption: boolean;
    present: Block | null;
    readonly test: Id<Expression>;
    readonly yes: Id<Expression> | null;
    readonly no: Id<Expression>;
    constructor(test: Id<Expression>, yes: Id<Expression> | null, no: Id<Expression>) {
        this.applied = null;
        this.keepOption = false;
        this.present = null;
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

export class Fallible implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly failed: Block;
    readonly unit: boolean;
    // The labelled block that hands over the success, when the Result has to end before the failure block.
    label: uint32 | null;
    constructor(value: Id<Expression>, failed: Block, unit: boolean) {
        this.label = null;
        this.unit = unit;
        this.value = value;
        this.failed = failed;
    }
}
