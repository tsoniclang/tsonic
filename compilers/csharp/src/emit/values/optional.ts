import type { ImplicitlyCopyable } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import { type Source } from "../frame/source.js";
// The forms of `T | null`: uint? and string? in a slot of a known type, Maybe<T> for every other T and for a type
// argument, and for a read loan a reference to the T that can be absent.
import type { Program } from "@program/rows/program";
import { optionalPayload } from "@program/types/type-contents";
import type { TypeId } from "@types/rows/type-rows";
import { optionalLoan } from "../../layout/loan.js";
import { absence, tagged } from "../../layout/union.js";
import {
    Aggregate,
    Child,
    DefaultValue,
    type Expression,
    Invoke,
    Literal,
    placeStep,
    Reference,
    Syntax,
    runtimeCall,
} from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";
import { discard, type Frame } from "../frame/frame.js";
import { fresh } from "./transfer.js";

const readPlace = "global::Tsonic.Runtime.Maybe.Place(in ";
const absentPlace = "global::Tsonic.Runtime.Absent.Place(";
const reachPlace = "global::Tsonic.Runtime.Maybe.Reach(ref ";

function valuePlace(actual: Type): string {
    return actual.optional ? "global::Tsonic.Runtime.Maybe.Place(" : absentPlace;
}

// A lambda returns the place of an optional value as `ref`.
export function reachable(start: string): string {
    return start === readPlace ? reachPlace : start;
}

// Loan<Maybe<T>> as the Loan<T> of a function that takes `T | null`.
export function presentLoan(frame: mut<Frame>, value: uint32): uint32 {
    const actual = frame.routine.expressionTypes[value];
    if (!actual.address || !actual.refReturn.isEmpty() || !actual.optional) {
        return value;
    }
    const outer = frame.type;
    frame.type = optionalLoan(actual);
    frame.type.address = true;
    const path = `, static place => ref ${reachPlace}place.Value))`;
    const result = frame.add(runtimeCall("Loan", [".Field(", path], [value]));
    frame.type = outer;
    return result;
}

export function optionalForm(type: Type): boolean {
    return type.optional || type.lentOptional || type.nullable();
}

// The same value in the form that its destination has.
export function adapt(frame: mut<Frame>, value: uint32, wanted: Type): uint32 {
    const actual = frame.routine.expressionTypes[value];
    if (!optionalForm(actual) || !optionalForm(wanted)) {
        return value;
    }
    if (wanted.optional === actual.optional && wanted.lentOptional === actual.lentOptional) {
        return value;
    }
    if (wanted.lentOptional) {
        const lent = lentPart(frame, value);
        if (lent !== null) {
            return lent;
        }
    }
    const outer = frame.type;
    frame.type = wanted;
    frame.type.address = false;
    frame.type.refReturn = "";
    let source = value;
    if ((wanted.optional || wanted.lentOptional) && is<DefaultValue>(frame.routine.expressions[value])) {
        const none = absent(frame, wanted);
        frame.type = outer;
        return none;
    }
    if (wanted.lentOptional || actual.lentOptional) {
        const row: borrow<Expression> = frame.routine.expressions[value];
        if (is<DefaultValue | Literal>(row) || (wanted.lentOptional && fresh(frame, value))) {
            source = frame.keep(value);
        }
    }
    let result: uint32;
    if (wanted.lentOptional) {
        // The result of a call is a value. C# gives it a place for this statement if no `in` asks for one.
        const made = is<Invoke>(frame.routine.expressions[source]) && actual.refReturn.isEmpty();
        const start = made ? valuePlace(actual) : actual.optional ? readPlace : absentPlace + "in ";
        result = frame.add(placeStep([start, ")"], [source]));
    } else if (wanted.optional) {
        result = actual.lentOptional
            ? frame.add(new Syntax([`global::Tsonic.Runtime.${wanted.itemRelease}.Read(in `, ")"], [source]))
            : frame.add(new Syntax(["global::Tsonic.Runtime.Maybe.From(", ")"], [source]));
    } else if (actual.lentOptional) {
        const method = wanted.nullableReference ? "Reference" : "Read";
        result = frame.add(new Syntax([`global::Tsonic.Runtime.Absent.${method}(in `, ")"], [source]));
    } else {
        result = frame.add(new Syntax(["", wanted.nullableReference ? ".Reference()" : ".Nullable()"], [source]));
    }
    frame.type = outer;
    return result;
}

// The reference behind a value that was read from one: Maybe<T> from `in T`, and then `in T` again.
function lentPart(frame: Frame, value: uint32): uint32 | null {
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (!is<Syntax>(row) || row.projection || row.children.len() !== 1) {
        return null;
    }
    const source: uint32 = row.children[0];
    return frame.routine.expressionTypes[source].lentOptional ? source : null;
}

export function absent(frame: mut<Frame>, wanted: Type): uint32 {
    if (wanted.lentOptional) {
        return frame.add(placeStep([`global::Tsonic.Runtime.Absent.Of<${wanted.keyword}>()`], []));
    }
    let value = new DefaultValue();
    value.keyword = wanted.keyword;
    return frame.add(value);
}

// The source type of a value and the source type of its destination.
export class Conversion implements ImplicitlyCopyable {
    readonly from: TypeId;
    readonly to: TypeId;

    constructor(from: TypeId, to: TypeId) {
        this.from = from;
        this.to = to;
    }
}

// Null if the value is a larger union, which has a tag of its own.
export function deliverOptional(
    frame: mut<Frame>,
    program: Program,
    types: Conversion,
    value: uint32,
    wanted: Type,
): uint32 | null {
    const from = types.from;
    const to = types.to;
    const actual = frame.routine.expressionTypes[value];
    if (optionalForm(actual)) {
        return adapt(frame, value, wanted);
    }
    const outer = frame.type;
    frame.type = wanted;
    frame.type.address = false;
    frame.type.refReturn = "";
    let result: uint32 | null = null;
    if (actual.unionLoan) {
        result = fromLoan(frame, program, to, value, wanted);
    } else if (absence(program, from)) {
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (!is<Literal | Reference | DefaultValue>(item)) {
            discard(frame, value);
        }
        result = absent(frame, wanted);
    } else if (actual.variable || !tagged(program, from)) {
        if (wanted.lentOptional) {
            result = frame.add(placeStep(["", ""], [value]));
        } else {
            const part = optionalPayload(program, to);
            let aggregate = new Aggregate(wanted);
            aggregate.armIndex = (part ?? from).position + 1;
            aggregate.items.push(new Child(value));
            result = frame.add(move(aggregate));
        }
    }
    frame.type = outer;
    return result;
}

function fromLoan(frame: mut<Frame>, program: Program, to: TypeId, value: uint32, wanted: Type): uint32 {
    const inside = wanted.optional ? optionalLoan(wanted).keyword : wanted.keyword.split("?")[0];
    const held = frame.keep(value);
    if (wanted.lentOptional) {
        const none = `.Tag == 0U ? ref global::Tsonic.Runtime.Absent.Of<${inside}>() : ref `;
        return frame.add(placeStep(["(", none, `.As<${inside}>())`], [held, held]));
    }
    const wrap = wanted.optional ? `new ${wanted.keyword}(` : "(";
    return frame.add(
        new Syntax(["(", `.Tag == 0U ? default(${wanted.keyword}) : ${wrap}`, `.Read<${inside}>()))`], [held, held]),
    );
}

// Each side lends its value or has none, and one of them lends.
export function lentChoice(source: Source, yes: Use, no: Use): boolean {
    const first = absence(source.program, source.body.expression(yes.expression).type);
    const second = absence(source.program, source.body.expression(no.expression).type);
    return (yes.mode.read() || first) && (no.mode.read() || second) && !(first && second);
}
