import type { Shapes } from "../../layout/size.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { Join } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import type { Verified } from "@core/bodies/verified";
import type { Operation } from "@core/operations/operation";
import { Borrow } from "@core/operations/transfer";
import { Site, type Nesting } from "@program/reads/nesting";
import type { Routine } from "../../tree/routine.js";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { plainType, storage } from "../../layout/shape.js";
import { tagged } from "../../layout/union.js";
import { Type } from "../../tree/type.js";
import { kindBFloat16, kindInt8, kindUInt8, kindInt16, kindUInt16, kindInt32, kindUInt32, kindInt64, kindUInt64, kindInt128, kindUInt128, kindString } from "@types/domains/domains";
import { type BuiltIn, builtJoin, builtSplit, builtUpper, builtLower, builtParse, builtTrim, builtReplaceAll, builtFromCode, builtFromBytes, builtToBytes, builtStart, builtEnd, builtFind, builtFindLast, builtAfter, builtSlice, builtAt16, builtOffset16, builtAt8, builtOffset8,
    builtNext, builtPrevious, builtCode, builtCharCode, builtCode8, builtCode16, builtIsEmpty, builtByteCount, builtCharacterCount, builtCompare, builtContains,
    builtStartsWith, builtEndsWith } from "@types/builtins/operations";
import { Cast, Literal, Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

function decimal(program: Program, rows: Body, slot: Id<Slot>): boolean {
    const kind = program.types.kind(rows.slot(slot).type);
    return kind.same(kindInt8) || kind.same(kindUInt8) || kind.same(kindInt16) || kind.same(kindUInt16)
        || kind.same(kindInt32) || kind.same(kindUInt32) || kind.same(kindInt64) || kind.same(kindUInt64)
        || kind.same(kindInt128) || kind.same(kindUInt128);
}

// Index the two whole, single-use grants in reverse. The producer keeps
// its place and failure edge. No temporary text or loan is materialized.
export class TextCounts {
    results: Map<uint32, uint32>;
    skip: Set<uint32>;

    constructor(program: Program, code: Verified, nesting: Nesting, routine: mut<Routine>) {
        this.results = new Map<uint32, uint32>();
        this.skip = new Set<uint32>();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const count = code.body.row(id).operation;
            if (!is<Call>(count) || !is<BuiltInTarget>(count.target) || !count.target.operation.same(builtByteCount)) continue;
            const dest = count.result;
            const input = nesting.at(new Site(id, 0));
            if (dest === null || input === null || !input.here) continue;
            const loan = code.body.row(input.producer).operation;
            if (!is<Borrow>(loan) || !loan.access.read()) continue;
            const value = nesting.at(new Site(input.producer, 0));
            if (value === null || !value.here) continue;
            const made = code.body.row(value.producer).operation;
            let slot: Id<Slot> | null = null;
            if (is<Join>(made) && made.parts.count === 1) {
                const part = code.body.taken(code.body.at(made.parts, 0));
                if (!is<Id<Slot>>(part) || !decimal(program, code.body, part)) continue;
                slot = made.result;
            } else if (is<Call>(made) && is<BuiltInTarget>(made.target) && made.target.operation.same(builtSlice)) {
                slot = made.result;
            }
            if (slot === null) continue;
            this.results.set(value.producer.position, dest.position);
            this.skip.add(id.position);
            this.skip.add(input.producer.position);
            routine.omitted.add(loan.result.position);
            routine.omitted.add(slot.position);
        }
    }
}

function argumentsOf(shapes: Shapes, rows: Body, op: Call | Join, name: string): TextCall | null {
    const inputs = is<Join>(op) ? op.parts : op.inputs;
    let call = new TextCall(name);
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const value = whole(shapes, rows.taken(rows.at(inputs, i)));
        if (value === null) return null;
        call.arguments.add(move(value));
    }
    return move(call);
}

export function countText(shapes: Shapes, rows: Body, op: Operation, dest: uint32): Assign | null {
    if (!is<Call | Join>(op)) throw new Error("Missing text producer");
    const call = argumentsOf(shapes, rows, op, is<Join>(op) ? "DecimalWidth" : "SliceByteCount");
    return call === null ? null : new Assign(dest, move(call));
}

function method(built: BuiltIn): string | null {
    if (built.same(builtJoin)) return "Join";
    if (built.same(builtSplit)) return "Split";
    if (built.same(builtUpper)) return "Upper";
    if (built.same(builtLower)) return "Lower";
    if (built.same(builtFromCode)) return "FromCode";
    if (built.same(builtToBytes)) return "ToBytes";
    if (built.same(builtFromBytes)) return "FromBytes";
    if (built.same(builtReplaceAll)) return "ReplaceAll";
    if (built.same(builtTrim)) return "Trim";
    if (built.same(builtStart)) return "Start";
    if (built.same(builtEnd)) return "Finish";
    if (built.same(builtFind)) return "Find";
    if (built.same(builtFindLast)) return "FindLast";
    if (built.same(builtAfter)) return "After";
    if (built.same(builtSlice)) return "Slice";
    if (built.same(builtAt8)) return "At8";
    if (built.same(builtOffset8)) return "Offset8";
    if (built.same(builtAt16)) return "At16";
    if (built.same(builtOffset16)) return "Offset16";
    if (built.same(builtNext)) return "Next";
    if (built.same(builtPrevious)) return "Previous";
    if (built.same(builtCode)) return "Code";
    if (built.same(builtIsEmpty)) return "IsEmpty";
    if (built.same(builtByteCount)) return "ByteCount";
    if (built.same(builtCharacterCount)) return "CharacterCount";
    if (built.same(builtCompare)) return "Compare";
    if (built.same(builtContains)) return "Contains";
    if (built.same(builtStartsWith)) return "StartsWith";
    if (built.same(builtEndsWith)) return "EndsWith";
    return null;
}

function parseMethod(program: Program, target: BuiltInTarget): string | null {
    const number = plainType(program.types.kind(target.type));
    if (number === null) return null;
    if (number.keyword === "double") return "ParseDouble";
    if (number.keyword === "float") return "ParseSingle";
    if (number.keyword === "global::System.Half") return "ParseHalf";
    if (number.keyword === "global::Tsonic.Runtime.BFloat") return "ParseBFloat";
    return `ParseInteger<${number.keyword}>`;
}

export function textCall(shapes: Shapes, rows: Body, row: Call, target: BuiltInTarget): Assign | null {
    const program: borrow<Program> = shapes.program;
    const built = target.operation;
    if (built.same(builtCharCode) || built.same(builtCode8) || built.same(builtCode16)) {
        const slot = row.result;
        if (slot === null || row.inputs.count !== 1) return null;
        const source = whole(shapes, rows.taken(rows.at(row.inputs, 0)));
        if (source === null) return null;
        if (built.same(builtCharCode)) return new Assign(slot.position, move(source));
        const type = plainType(program.types.kind(rows.slot(slot).type));
        if (type === null) return null;
        let cast = new Cast(type, "", move(source), true, true);
        // The checked intermediate rejects the non-ASCII half of byte.
        if (built.same(builtCode8)) cast.via = "sbyte";
        return new Assign(slot.position, move(cast));
    }
    const name = built.same(builtParse) ? parseMethod(program, target) : method(built);
    if (name === null) return null;
    let call = argumentsOf(shapes, rows, row, name);
    const slot = row.result;
    if (slot === null || call === null) return null;
    const result = rows.slot(slot).type;
    if (tagged(program, result)) call.optional = new Type(`T${result.position}`);
    let assign = new Assign(slot.position, move(call));
    assign.install = storage(shapes, result);
    return move(assign);
}

export function joinText(shapes: Shapes, rows: Body, row: Join, skipFirst: boolean): Assign | null {
    const program: borrow<Program> = shapes.program;
    let call = new TextCall("Concat");
    let direct = true;
    for (let i: uint32 = skipFirst ? 1 : 0; i < row.parts.count; i += 1) {
        const part = rows.taken(rows.at(row.parts, i));
        let value = whole(shapes, part);
        let text = is<TextLiteral>(value);
        if (is<Reference>(value)) {
            if (!is<Id<Slot>>(part)) return null;
            const kind = program.types.kind(rows.slot(part).type);
            text = kind.same(kindString);
            if (decimal(program, rows, part) && call.integerAt === null) call.integerAt = call.arguments.count;
            else if (!text) direct = false;
            call.brain.add(kind.same(kindBFloat16));
        } else if (is<Literal>(value)) {
            direct = false;
            call.brain.add(value.type.keyword === "global::Tsonic.Runtime.BFloat");
        }
        else if (is<TextLiteral>(value)) call.brain.add(false);
        else return null;
        if (call.arguments.count === 0 && i + 1 === row.parts.count && text) return new Assign(row.result.position, move(value));
        call.arguments.add(move(value));
    }
    if (!direct) call.integerAt = null;
    return new Assign(row.result.position, move(call));
}
