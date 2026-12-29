import { issueCODE07 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import type { Siblings } from "../../syntax/nodes/children.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { ParameterList, type PassingMode, sameTypeId, type TypeId } from "../../types/rows/type-rows.js";
import { CallableOrigins, resultBinding } from "../inputs/origins.js";
import type { AnnotationRole } from "./requests.js";
import type { Annotations } from "../inputs/type-syntax.js";

const inputCount = "The arrow has another number of inputs than the function type of `code`.";
const inputType =
    "This input has another type, or is passed in another way, than in the function type of `code`. Leave the type out.";
const resultType = "This result is another one than in the function type of `code`. Leave the type out.";

// The parts of an arrow that can have a type.
export class ArrowInputs implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly parameters: Siblings;
    readonly result: NodeId | null;
    // The class around, and the place of the arrow. Null in a text of `code`.
    readonly self: TypeId | null;
    readonly role: AnnotationRole | null;

    constructor(
        node: NodeId,
        parameters: Siblings,
        result: NodeId | null,
        self: TypeId | null,
        role: AnnotationRole | null,
    ) {
        this.node = node;
        this.parameters = parameters;
        this.result = result;
        this.self = self;
        this.role = role;
    }
}

// The arrow of a text, and the function type that it has to have.
export class ComputedHeader implements ImplicitlyCopyable {
    readonly arrow: ArrowInputs;
    readonly expected: TypeId;

    constructor(arrow: ArrowInputs, expected: TypeId) {
        this.arrow = arrow;
        this.expected = expected;
    }
}

class ExpectedInput implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly mode: PassingMode;

    constructor(type: TypeId, mode: PassingMode) {
        this.type = type;
        this.mode = mode;
    }
}

function refuse(bindings: Bindings, site: NodeId, reason: string, reports: mut<Reports>): void {
    reports.report(Finding.hinted(issueCODE07, bindings.syntax().span(site), null, reason));
}

function input(
    bindings: Bindings,
    parameter: NodeId,
    wanted: ExpectedInput,
    annotations: mut<Annotations>,
    reports: mut<Reports>,
): void {
    const syntax = bindings.syntax();
    const data = syntax.production(parameter);
    if (!is<Parameter>(data)) {
        throw new Error("Expected arrow parameter");
    }
    if (data.annotation === null) {
        annotations.assign(parameter, wanted.type);
        const name = data.name.of(parameter);
        if (!hasParts(syntax, name)) {
            annotations.assign(name, wanted.type);
        }
        return;
    }
    const type = annotations.get(parameter);
    if (type === null) {
        return;
    }
    if (!sameTypeId(type, wanted.type) || !annotations.access(syntax, parameter).same(wanted.mode)) {
        refuse(bindings, data.annotation.of(parameter), inputType, reports);
    }
}

// Whether the written result is that of the signature, with the origin of what it borrows.
function result(
    bindings: Bindings,
    header: ComputedHeader,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): void {
    const node = header.arrow.result;
    const type = node === null ? null : annotations.get(node);
    if (node === null || type === null) {
        return;
    }
    const expected = header.expected;
    const wanted = types.resultBindingId(expected);
    if (
        !sameTypeId(type, types.resultType(expected)) ||
        !annotations.loans.access(node).same(types.binding(wanted).access)
    ) {
        refuse(bindings, node, resultType, reports);
        return;
    }
    let inputs = new ParameterList();
    for (let slot: uint32 = 0; slot < types.parameterCount(expected); slot += 1) {
        inputs.append(types.parameterType(expected, slot), types.parameterAccess(expected, slot));
    }
    const origins = new CallableOrigins(header.arrow.node, null, null, inputs, type);
    const binding = resultBinding(bindings, types, annotations.loans, origins, reports);
    if (binding !== null && !binding.same(wanted)) {
        refuse(bindings, node, resultType, reports);
    }
}

// Gives each input without a type the one of the signature, and compares what is written. False after a finding.
export function compareComputed(
    bindings: Bindings,
    header: ComputedHeader,
    types: mut<Types>,
    annotations: mut<Annotations>,
    reports: mut<Reports>,
): boolean {
    const arrow = header.arrow;
    const expected = header.expected;
    const syntax = bindings.syntax();
    const before = reports.findingCount();
    const count = types.parameterCount(expected);
    const written = arrow.parameters.count;
    if (!reports.admitWork(chargeHeaders, count + 1, syntax.span(arrow.node))) {
        return false;
    }
    for (let slot: uint32 = 0; slot < written && slot < count; slot += 1) {
        const parameter = syntax.child(arrow.node, arrow.parameters.first + slot);
        const wanted = new ExpectedInput(types.parameterType(expected, slot), types.parameterAccess(expected, slot));
        input(bindings, parameter, wanted, annotations, reports);
    }
    if (written !== count) {
        const site = written > count ? syntax.child(arrow.node, arrow.parameters.first + count) : arrow.node;
        refuse(bindings, site, inputCount, reports);
    }
    if (reports.findingCount() === before) {
        result(bindings, header, types, annotations, reports);
    }
    return reports.findingCount() === before;
}
