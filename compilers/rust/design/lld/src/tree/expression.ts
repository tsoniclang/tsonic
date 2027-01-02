import {
    type FieldStorage,
    type LaunchAction,
    type ArmAction,
    type ForeignAccess,
    type Adjustment,
} from "./choices.js";
/** [lld]
 * A function item retains its explicit generic arguments through every adapter.
 * A supplied operation may qualify its function by the trait that also determines its payload.
 * A qualified constant refers to the trait applied to the exact determining arguments on the unit receiver.
 * Dispatch names an optional static trait path for an associated function with no implicit receiver. The failure convention is independent of the spelling.
 * Owns: Closed Rust expression rows of one tree.
 * Store each explicit type argument at its particular invocation.
 * Invoke records whether its declared result is unit before the failure wrapper.
 * A struct initializer carries its marker field name. A qualified call carries owner arguments independently of function arguments.
 * A variant or a present option can bind its value in an immediate match. Carry its Rust word on the path or payload.
 * Invoke records receiver syntax once. Presence tests a place for a present or absent optional value.
 * Invoke has the same result convention as Dispatch. Null means a plain value. True uses its selected failure route. False unwraps a call proved total.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * A qualified call in the current receiver implementation uses CurrentOwner. A different applied owner retains its type arguments.
 * Excludes: Source semantics and printing.
 */

import { design } from "../../design.js";
import type { Block } from "./block.js";
import { type Growth, type MachineElement } from "./instruction.js";
import type { MachineOp } from "@core/operations/machine";
import type { Arity, ArrowForm, Parameter, Type } from "./type.js";
import type { RoutineName } from "./routine.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Character, Literal } from "./literal.js";
import type { BinaryOperator } from "./operator.js";
import type { Run } from "./run.js";
import type { Id } from "@base/identity/id";

export class Instruction implements ImplicitlyCopyable {
    readonly operation: MachineOp;
    readonly premise: string | null;
    readonly inputs: Run<Expression>;
    readonly element: MachineElement;
    readonly growth: Growth | null;

    constructor(operation: MachineOp, inputs: Run<Expression>, element: MachineElement, growth: Growth | null) {
        design();
    }

    /** [lld] Whether Rust warns when a statement drops the result: the old value of a replacement. */
    mustUse(): boolean {
        design();
    }
}

/** [lld] A null payload selects the route number. The native binding identifies the displaced return value to extract otherwise. */
export class PendingPart implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly payload: Id<Binding> | null;
    constructor(label: uint32, payload: Id<Binding> | null) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    /** [lld] One-based index within accesses of this binding. Zero for an untracked adapter variable. */
    ordinal: uint32;
    take: boolean;
    write: boolean;
    readonly name: Id<Binding>;
    constructor(name: Id<Binding>) {
        design();
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly left: Id<Expression>;
    readonly operator: BinaryOperator;
    readonly right: Id<Expression>;
    constructor(left: Id<Expression>, operator: BinaryOperator, right: Id<Expression>) {
        design();
    }
}
export class Negated implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        design();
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
        design();
    }
}
export class ByteStep implements ImplicitlyCopyable {
    readonly text: Id<Binding>;
    readonly offset: Id<Expression>;
    readonly previous: boolean;
    readonly code: boolean;
    constructor(text: Id<Binding>, offset: Id<Expression>, previous: boolean, code: boolean) {
        design();
    }
}
export class TextValue implements ImplicitlyCopyable {
    readonly text: string;
    readonly ownedText: boolean;
    constructor(text: owned<string>, ownedText: boolean) {
        design();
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
        design();
    }
}

export class Builtin implements ImplicitlyCopyable {
    qualification: Type | null;
    readonly path: string;
    readonly inputs: Run<Expression>;
    readonly propagate: boolean;
    /** [lld] The native error converts to Failure through From. Convert explicitly when a local route consumes the result. */
    convertFailure: boolean;
    /** [lld] Every integer literal input is constrained by the runtime signature. */
    typedIntegers: boolean;
    constructor(path: owned<string>, inputs: Run<Expression>, propagate: boolean) {
        design();
    }
}

export class Cloned implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    /** [lld] Use to_owned for concrete string contents, clone for concrete values with unambiguous method lookup, and the explicit Clone trait for an empty method. */
    readonly method: string;
    constructor(value: Id<Expression>, method: owned<string>) {
        design();
    }
}

export class TemplatePart implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly bound: uint32;
    constructor(value: Id<Expression>, bound: uint32) {
        design();
    }
}

export class Template implements ImplicitlyCopyable {
    readonly parts: Run<TemplatePart>;
    constructor(parts: Run<TemplatePart>) {
        design();
    }
}

export class Address implements ImplicitlyCopyable {
    readonly place: Id<Expression>;
    readonly mutable: boolean;
    readonly reference: boolean;
    constructor(place: Id<Expression>, mutable: boolean, reference: boolean) {
        design();
    }
}

export class Load implements ImplicitlyCopyable {
    readonly pointer: Id<Expression>;
    readonly safe: boolean;
    constructor(pointer: Id<Expression>, safe: boolean) {
        design();
    }
}

/** [lld] Native indexing uses an already selected owner and saved index. Its access follows the enclosing place. */
export class Element implements ImplicitlyCopyable {
    packed: boolean;
    readonly list: Id<Expression>;
    readonly index: Id<Expression>;
    readonly fixed: boolean;
    constructor(list: Id<Expression>, index: Id<Expression>, fixed: boolean) {
        design();
    }
}

export class Vector implements ImplicitlyCopyable {
    readonly elements: Run<Expression>;
    readonly fixed: boolean;
    constructor(elements: Run<Expression>, fixed: boolean) {
        design();
    }
}

export class Cast implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly type: string;
    constructor(value: Id<Expression>, type: owned<string>) {
        design();
    }
}

export class Presence implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly present: boolean;

    constructor(value: Id<Expression>, present: boolean) {
        design();
    }
}

export class Method implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly name: string;
    constructor(value: Id<Expression>, name: owned<string>) {
        design();
    }
}

export class Minus implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        design();
    }
}

export class Field implements ImplicitlyCopyable {
    /** [lld] Form of a native field whose stored type differs from the source type. */
    storage: FieldStorage;
    /** [lld] Rust path of the struct that has this field, for a pattern below an arm of a union. Null where the object is not
     * below an arm, and where no pattern can name the field. Set by values/storage and values/arm, read by printer/access. */
    structure: string | null;
    readonly object: Id<Expression>;
    readonly name: string;
    constructor(object: Id<Expression>, name: owned<string>) {
        design();
    }
}

export class Initializer implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Expression>;
    constructor(name: owned<string>, value: Id<Expression>) {
        design();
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
        design();
    }
}

export class Receiver implements ImplicitlyCopyable {
    readonly step: boolean;
    constructor(step: boolean) {
        design();
    }
}

export class Filled implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly count: uint32;
    readonly changes: Run<Initializer>;

    constructor(value: Id<Expression>, count: uint32, changes: Run<Initializer>) {
        design();
    }
}

export class Completion implements ImplicitlyCopyable {
    readonly slot: Id<Binding>;
    readonly close: string | null;
    constructor(slot: Id<Binding>, close: owned<string | null>) {
        design();
    }
}

export class Launch implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly release: uint32;
    readonly action: LaunchAction;
    readonly completion: Completion | null;
    /** [lld] Map retention over the successful handle only when the producer itself returns a native Result. */
    readonly fallibleProducer: boolean;

    constructor(
        value: Id<Expression>,
        release: uint32,
        action: LaunchAction,
        completion: Completion | null,
        fallibleProducer: boolean,
    ) {
        design();
    }
}

export class Global implements ImplicitlyCopyable {
    qualification: Type | null;
    readonly path: string;
    readonly lazy: boolean;
    constructor(path: owned<string>, lazy: boolean) {
        design();
    }
}

export class RuntimeOperation implements ImplicitlyCopyable {
    readonly key: string;
    readonly inputs: Run<Parameter>;
    readonly element: Type | null;
    /** [lld] The zero value of one element of an unfilled list. Otherwise null. */
    readonly zero: Id<Expression> | null;
    constructor(key: owned<string>, inputs: Run<Parameter>, element: Type | null, zero: Id<Expression> | null) {
        design();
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

/** [lld] A native scoped job. A selected worker consumes the whole callable and reports its own failure.
 * Only a direct job written at the call uses FunctionValue for the closure record instead. */
export class JobValue implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly form: ArrowForm;
    readonly worker: RoutineName | null;
    readonly fails: boolean;
    constructor(value: Id<Expression>, form: ArrowForm, worker: RoutineName | null, fails: boolean) {
        design();
    }
}

/** [lld] A scalar conversion uses its conversion name. A boxed job carries its complete selected callable form. */
export class Adapt implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly form: Adjustment | ArrowForm;
    constructor(value: Id<Expression>, form: Adjustment | ArrowForm) {
        design();
    }
}

export class ForeignName implements ImplicitlyCopyable {
    readonly path: string;
    readonly actuals: Run<Type>;
    readonly access: ForeignAccess;

    constructor(path: owned<string>, actuals: Run<Type>, access: ForeignAccess) {
        design();
    }
}

export class Foreign implements ImplicitlyCopyable {
    readonly worker: ArrowForm | null;
    readonly target: ForeignName;
    readonly inputs: Run<Expression>;
    readonly premise: string | null;
    constructor(target: ForeignName, inputs: Run<Expression>, premise: owned<string | null>, worker: ArrowForm | null) {
        design();
    }
}

export class NativeResult implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly error: string;
    constructor(value: Id<Expression>, error: owned<string>) {
        design();
    }
}

export class Optional implements ImplicitlyCopyable {
    /** [lld] The payload type, where Rust cannot take it from the value: a box of a class that stands for an interface. */
    payload: Id<Type> | null;
    readonly value: Id<Expression> | null;
    constructor(value: Id<Expression> | null) {
        design();
    }
}

export class Payload implements ImplicitlyCopyable {
    readonly owner: Id<Expression>;
    readonly write: boolean;
    readonly boxed: boolean;
    readonly word: string;
    constructor(owner: Id<Expression>, write: boolean, boxed: boolean, word: owned<string>) {
        design();
    }
}

export class VariantPath implements ImplicitlyCopyable {
    readonly path: string;
    readonly optional: boolean;

    readonly word: string;
    constructor(path: owned<string>, optional: boolean, word: owned<string>) {
        design();
    }
}

export class Matches implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly tags: Run<VariantPath> | boolean;

    constructor(value: Id<Expression>, tags: Run<VariantPath> | boolean) {
        design();
    }
}

export class Extract implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly tag: VariantPath;
    readonly write: boolean;
    readonly consume: boolean;
    readonly boxed: boolean;
    constructor(value: Id<Expression>, tag: VariantPath, write: boolean, consume: boolean, boxed: boolean) {
        design();
    }
}

export class Mapping implements ImplicitlyCopyable {
    readonly source: VariantPath;
    readonly target: VariantPath;
    readonly action: ArmAction;
    constructor(source: VariantPath, target: VariantPath, action: ArmAction) {
        design();
    }
}

export class Remap implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly mappings: Run<Mapping>;
    readonly reference: boolean;
    readonly partial: boolean;

    constructor(value: Id<Expression>, mappings: Run<Mapping>, reference: boolean, partial: boolean) {
        design();
    }
}

// The read view of a union. The method beside the union holds the arms of this conversion.
export class UnionView implements ImplicitlyCopyable {
    readonly source: string;
    readonly method: string;
    readonly optional: boolean;
    readonly arms: Remap;

    constructor(source: owned<string>, method: owned<string>, optional: boolean, arms: Remap) {
        design();
    }
}

export class TaskStart implements ImplicitlyCopyable {
    readonly release: uint32;

    readonly caller: boolean;
    constructor(release: uint32, caller: boolean) {
        design();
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
        design();
    }
}

export class Indirect implements ImplicitlyCopyable {
    readonly callee: Id<Expression>;
    readonly inputs: Run<Expression>;
    readonly fails: boolean | null;

    form: ArrowForm | null;
    /** [lld] The callee is a shared loan of a value whose type also has changing closures. The call reaches only the reading ones.
     * Set by expressions/calls, printed as call_ref. */
    reads: boolean;
    constructor(callee: Id<Expression>, inputs: Run<Expression>, fails: boolean | null) {
        design();
    }
}

export class Captured implements ImplicitlyCopyable {
    readonly entry: FunctionValue;
    readonly name: string;
    readonly object: Id<Expression>;
    readonly local: boolean;

    constructor(entry: FunctionValue, name: owned<string>, object: Id<Expression>, local: boolean) {
        design();
    }
}

export class ClosureCase implements ImplicitlyCopyable {
    readonly entry: FunctionValue;
    readonly name: string;
    readonly local: boolean;
    readonly borrowed: boolean;
    /** [lld] The closure changes what it holds. Such a case is absent from call_ref. Set by types/arrow. */
    mutates: boolean;
    constructor(entry: FunctionValue, name: owned<string>, local: boolean, borrowed: boolean) {
        design();
    }
}

export class Dispatch implements ImplicitlyCopyable {
    trait: string | null;
    readonly method: string;
    readonly inputs: Run<Expression>;
    readonly fails: boolean | null;
    constructor(method: owned<string>, inputs: Run<Expression>, fails: boolean | null) {
        design();
    }
}

export class Projection implements ImplicitlyCopyable {
    readonly tag: VariantPath;
    readonly boxed: boolean;
    readonly name: string;
    /** [lld] Rust path of the struct in this arm. Null where a pattern cannot name the field. */
    readonly structure: string | null;

    constructor(tag: VariantPath, boxed: boolean, name: owned<string>, structure: owned<string | null>) {
        design();
    }
}

export class Common implements ImplicitlyCopyable {
    readonly owner: Id<Expression>;
    readonly fields: Run<Projection>;
    readonly write: boolean;

    readonly exhaustive: boolean;

    constructor(owner: Id<Expression>, fields: Run<Projection>, write: boolean, exhaustive: boolean) {
        design();
    }
}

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
        design();
    }
}

export class Tuple implements ImplicitlyCopyable {
    readonly parts: Run<Expression>;
    constructor(parts: Run<Expression>) {
        design();
    }
}

export class NativeField implements ImplicitlyCopyable {
    readonly source: Id<Expression>;
    readonly position: uint32;
    readonly range: boolean;
    constructor(source: Id<Expression>, position: uint32, range: boolean) {
        design();
    }
}

/** [lld] A closure that a native function calls. suppliedExecutor: the last input is a loan of the executor that this caller gives. Its
 * type is written, since Rust infers no loan that holds for every call where the closure stands first in a tuple. */
export class Callback implements ImplicitlyCopyable {
    retainExecutor: boolean;
    suppliedExecutor: boolean;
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
        design();
    }
}

/** [lld] Two native homes of a field. Only a conditional completion requires a presence test. The structure names the pattern that
 * lends one field of the assembled value and leaves its neighbours free. */
export class Part implements ImplicitlyCopyable {
    readonly whole: boolean;
    readonly owner: Id<Binding>;
    readonly local: Id<Binding>;
    readonly name: string;
    readonly write: boolean;
    structure: string | null;
    /** [lld] An end consumes this field. A mixed receiver is absent there, so the part gives up its own option. */
    taken: boolean;
    constructor(owner: Id<Binding>, local: Id<Binding>, name: owned<string>, write: boolean, whole: boolean) {
        design();
    }
}

/** [lld] A Rust boolean literal. */
/** [lld] A required Rust expression position that shared proves unreachable. */
export class Excluded implements ImplicitlyCopyable {}

/** [lld] The value of a store whose place already holds the first part. The calls append the rest. They stand where the store would.
 * Made by emit/expressions/growth and consumed by extendPlace alone. */
export class Grown implements ImplicitlyCopyable {
    readonly calls: Run<Expression>;

    constructor(calls: Run<Expression>) {
        design();
    }
}

/** [lld] Eliminate the impossible successful value of a call that returns never. */
export class Absurd implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        design();
    }
}

export class Truth implements ImplicitlyCopyable {
    readonly value: boolean;
    constructor(value: boolean) {
        design();
    }
}

/** [lld] Rust value with lexical preparation, including an expression arm. */
export class TailValue implements ImplicitlyCopyable {
    readonly before: Block;
    readonly value: Id<Expression>;
    constructor(before: Block, value: Id<Expression>) {
        design();
    }
}

/** [lld] The payload that the enclosing IfValue has matched. Valid only inside its applied value. */
export class Chosen implements ImplicitlyCopyable {}

/** [lld] Evaluate just one selected Rust expression. A null yes arm unwraps Some in a match. */
export class IfValue implements ImplicitlyCopyable {
    /** [lld] What stands for a matched payload, null for the payload itself. It can call the payload through Chosen.
     * Set by expressions/calls, so that each arm makes its own call. */
    applied: Id<Expression> | null;
    /** [lld] Keep the original option on a present bare coalescence with unchanged result type. */
    keepOption: boolean;
    /** [lld] Acquisition at the selected present arm of a coalescence, before returning the match binding. */
    present: Block | null;
    readonly test: Id<Expression>;
    readonly yes: Id<Expression> | null;
    readonly no: Id<Expression>;
    constructor(test: Id<Expression>, yes: Id<Expression> | null, no: Id<Expression>) {
        design();
    }
}

/** [lld] Match a Rust Result at its own evaluation position when failure cannot pass on directly. */
export class Fallible implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly failed: Block;
    /** [lld] Destructure a unit success without introducing a value binding. */
    readonly unit: boolean;
    /** [lld] The number of a labelled block that hands over the success, so that the Result ends before the failure block. Null keeps both arms in the match. */
    label: uint32 | null;
    constructor(value: Id<Expression>, failed: Block, unit: boolean) {
        design();
    }
}
