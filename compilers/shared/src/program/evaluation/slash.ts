// Part 19 S6. A slash request executes as a call. Its checked result
// record stays in the machine. Only the payload becomes a constant.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { TextIndex } from "../../base/text/text-index.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { issueLINK07, issueREG01, issueREG02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Machine } from "../../evaluate/state/machine.js";
import { Produced } from "../../evaluate/state/outcome.js";
import { ObjectMark, type ObjectId, TextValue, type Value } from "../../evaluate/state/value.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt, sliceUnits, unitLength } from "../../platform/strings.js";
import { unitWidth, width16 } from "../../platform/text.js";
import { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { SlashLiteral } from "../../syntax/nodes/pattern.js";
import { kindAbsence } from "../../types/domains/domains.js";
import { Scalar } from "../../types/domains/value.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// Factory offsets count UTF-16 units of the original spelling. Neither
// a surrogate interior nor a position beyond the text is a valid offset.
function location(range: Span, text: string, offset: uint32): Span | null {
    let position: uint32 = 0;
    let units: uint32 = 0;
    while (position < unitLength(text)) {
        const scalar = scalarAt(text, position);
        if (scalar === null || units > offset) {
            return null;
        }
        const next = position + unitWidth(scalar);
        if (units === offset) {
            return new Span(range.key(), range.start() + position, range.start() + next);
        }
        units += width16(scalar);
        position = next;
    }
    return units === offset ? new Span(range.key(), range.end(), range.end()) : null;
}

function field(machine: Machine, types: Types, type: TypeId, object: ObjectId, name: string): Value | null {
    const slot = types.fieldPosition(type, name);
    return slot === null ? null : machine.memory.read(object, slot).value;
}

function problem(machine: Machine, types: Types, type: TypeId, object: ObjectId, data: SlashLiteral): Finding | null {
    const flags = field(machine, types, type, object, "flags");
    const offset = field(machine, types, type, object, "offset");
    const reason = field(machine, types, type, object, "reason");
    if (!is<Scalar>(flags) || !is<Scalar>(offset) || !is<TextValue>(reason) || unitLength(reason.text) === 0) {
        return null;
    }
    const flag = flags.booleanValue();
    if (flag === null) {
        return null;
    }
    const text = flag ? data.flags : data.text;
    const range = flag ? data.flagsSpan : data.patternSpan;
    const at = location(range, text, offset.bits.word3);
    if (at === null) {
        return null;
    }
    const written = sliceUnits(text, at.start() - range.start(), at.end() - range.start());
    if (written === null) {
        return null;
    }
    return Finding.unavailable(flag ? issueREG02 : issueREG01, at, written, reason.text);
}

export function projectSlash(
    bindings: Bindings,
    site: NodeId,
    machine: Machine,
    types: Types,
    result: Produced,
): Produced | Finding {
    const data = bindings.syntax().production(site);
    if (!is<SlashLiteral>(data)) {
        return result;
    }
    const arm = result.value.arm;
    const record = result.value.value;
    if (arm !== null && is<Id<ObjectMark>>(record)) {
        const value = types.fieldPosition(arm, "value");
        const error = types.fieldPosition(arm, "error");
        if (value === null || error === null) {
            throw new Error("Missing checked slash fields");
        }
        const type = types.argument(arm, error);
        if (types.kind(type).same(kindAbsence)) {
            return new Produced(machine.memory.read(record, value), types.argument(arm, value));
        }
        const detail = machine.memory.read(record, error).value;
        if (is<Id<ObjectMark>>(detail)) {
            const finding = problem(machine, types, type, detail, data);
            if (finding !== null) {
                return move(finding);
            }
        }
    }
    const binding = bindings.slash(site);
    if (binding === null) {
        throw new Error("Missing checked slash factory");
    }
    const name = bindings.syntax().span(bindings.nameNode(binding.declaration));
    return Finding.unavailable(
        issueLINK07,
        name,
        "slash",
        "Return a reason and an offset on a character boundary in the selected spelling.",
    );
}

// Within a module the binding is unique and its result type is closed.
// Each occurrence runs under the normal limits before sharing the data.
export class SlashPool {
    private names: TextIndex;
    private spellings: PairIndex;
    private values: PairIndex;

    constructor() {
        this.names = new TextIndex(0xffff_ffff);
        this.spellings = new PairIndex();
        this.values = new PairIndex();
    }

    share(this: mut<SlashPool>, bindings: Bindings, site: NodeId, value: ConstantId): ConstantId {
        const syntax = bindings.syntax();
        const data = syntax.production(site);
        if (!is<SlashLiteral>(data)) {
            return value;
        }
        const text = this.names.intern(data.text);
        const flags = this.names.intern(data.flags);
        if (text === null || flags === null) {
            throw new Error("Too many spellings for the syntax");
        }
        const next = this.spellings.count();
        const spelling = this.spellings.insert(text, flags, next) ?? next;
        const existing = this.values.insert(syntax.homeOf(site), spelling, value.position);
        return existing === null ? value : new Id<Constant>(existing);
    }
}
