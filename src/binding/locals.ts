import { legacyBody, legacyKind, legacyNameId, formArrowParameter, formCatchParameter, formConst, formLet,
    formModuleConstant, formUninitializedLet, formUsing } from "../syntax/legacy.js";
import { issueBIND01 } from "../diagnostics/codes.js";
import { Id } from "../base/id.js";
import { chargeBinding } from "../diagnostics/dimensions.js";
import { type NodeList } from "../syntax/node.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { invalidRange, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Bindings } from "./scopes.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

export class CaptureUse implements ImplicitlyCopyable {
    readonly occurrence: NodeId;
    readonly root: NodeId;
    readonly through: NodeId | null;

    constructor(occurrence: NodeId, root: NodeId, through: NodeId | null) {
        this.occurrence = occurrence;
        this.root = root;
        this.through = through;
    }
}

export class Captures {
    private slots: PairIndex;
    private rows: List<List<CaptureUse>>;

    constructor() {
        this.slots = new PairIndex();
        this.rows = createList<List<CaptureUse>>();
    }

    count(arrow: NodeId): uint32 {
        const index = this.slots.lookup(arrow.position, 0);
        return index === null ? 0 : rowCount(rowAt(this.rows, index));
    }

    at(arrow: NodeId, position: uint32): CaptureUse {
        const index = this.slots.lookup(arrow.position, 0);
        if (index === null) invalidRange("Missing capture");
        return rowAt(rowAt(this.rows, index), position);
    }

    record(this: mut<Captures>, syntax: Syntax, arrows: NodeList, occurrence: NodeId,
        root: NodeId, reports: mut<Reports>): boolean {
        let through: NodeId | null = null;
        for (let depth = arrows.count(); depth > 0; depth -= 1) {
            const arrow = arrows.at(depth - 1);
            if (root.position >= arrow.position && root.position < syntax.subtreeEnd(arrow)) break;
            if (!reports.admitWork(chargeBinding, 1, syntax.span(occurrence))) return false;
            const next = rowCount(this.rows);
            const slot = this.slots.insert(arrow.position, 0, next);
            if (slot === null) appendRow(this.rows, createList<CaptureUse>());
            appendRow(editRow(this.rows, slot ?? next), new CaptureUse(occurrence, root, through));
            through = arrow;
        }
        return true;
    }
}

class Shadow {
    readonly end: uint32;
    readonly name: uint32;
    readonly previous: uint32;

    constructor(end: uint32, name: uint32, previous: uint32) {
        this.end = end;
        this.name = name;
        this.previous = previous;
    }
}

export class LexicalNames {
    private visible: Uint32Vector;
    private stack: List<Shadow>;

    constructor(names: uint32) {
        this.stack = createList<Shadow>();
        this.visible = new Uint32Vector(names);
    }

    leave(this: mut<LexicalNames>, position: uint32): void {
        while (rowCount(this.stack) !== 0 && rowAt(this.stack, rowCount(this.stack) - 1).end <= position) {
            const shadow = popRow(this.stack);
            this.visible.replace(shadow.name, shadow.previous);
        }
    }

    resolve(name: uint32): uint32 {
        return name < this.visible.count() ? this.visible.at(name) : 0;
    }

    enter(this: mut<LexicalNames>, syntax: Syntax, owner: DeclarationId, block: NodeId,
        bindings: Bindings, reports: mut<Reports>, scope: NodeId): boolean {
        const definition = bindings.definition(owner);
        const outer = !legacyKind(syntax, definition).same(formModuleConstant) && legacyBody(syntax, definition).position === block.position;
        const end = syntax.subtreeEnd(block);
        for (let index: uint32 = 0; index < syntax.childCount(block); index += 1) {
            const item = syntax.child(block, index);
            const form = legacyKind(syntax, item);
            if (!form.same(formLet) && !form.same(formConst) && !form.same(formUninitializedLet) && !form.same(formArrowParameter)
                && !form.same(formCatchParameter) && !form.same(formUsing)) continue;
            const name = syntax.child(item, 0);
            const key = legacyNameId(syntax, name).position;
            const previous = this.resolve(key);
            const parameter = outer ? bindings.valueParameter(owner, legacyNameId(syntax, name)) : null;
            if (parameter !== null || (previous > scope.position && previous <= end)) {
                const prior = parameter ?? new Id<Node>(previous - 1);
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(syntax.child(prior, 0))))) return false;
                continue;
            }
            appendRow(this.stack, new Shadow(end, key, previous));
            while (this.visible.count() <= key) this.visible.append(0);
            this.visible.replace(key, item.position + 1);
        }
        return true;
    }
}
