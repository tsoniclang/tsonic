/** [lld]
 * Data and work: Prefix and binary choices, open delimiters, reduction and coalescing restrictions
 * Excludes: value semantics
 */

import { design } from "../../design.js";
import { AssignmentOperator, UnaryOperator, BinaryOperator } from "../tokens/operation-roles.js";
import type { NodeKind } from "../../platform/vocabulary.js";
import type { Child, Siblings } from "../nodes/children.js";
import type { FunctionModifier } from "../tokens/modifier.js";
import { type Terminal } from "../tokens/terminals.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Scanner } from "../tokens/scan.js";

class Delimiter implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: Delimiter): boolean {
        design();
    }
}

export class CallHead implements ImplicitlyCopyable {
    readonly types: Child | null;

    constructor(types: Child | null) {
        design();
    }
}

export class ArrowHead implements ImplicitlyCopyable {
    readonly parameters: Siblings;
    readonly annotation: Child | null;
    readonly suspension: FunctionModifier | null;

    constructor(parameters: Siblings, annotation: Child | null, suspension: FunctionModifier | null) {
        design();
    }
}

export const openConstruct = new Delimiter("Construct");
export const openArray = new Delimiter("ArrayLiteral");
export const openSpread = new Delimiter("Spread");
export const openRecord = new Delimiter("RecordLiteral");
export const openField = new Delimiter("FieldValue");
export const openTemplate = new Delimiter("Template");
export const openIndex = new Delimiter("Index");
export const openConditional = new Delimiter("Conditional");
export type Operation = AssignmentOperator | UnaryOperator | BinaryOperator | Delimiter | CallHead | ArrowHead;

export function matches(operation: Operation, delimiter: Delimiter): boolean {
    design();
}

export function binary(kind: Terminal): BinaryOperator | null {
    design();
}

export function priority(form: Operation): uint32 {
    design();
}

export function prefix(scanner: Scanner): UnaryOperator | null {
    design();
}

export function allowsArrow(open: Operation | null): boolean {
    design();
}

export function signedPower(top: Operation, next: BinaryOperator): boolean {
    design();
}

export function mixedCoalescing(top: Operation, next: BinaryOperator): boolean {
    design();
}
