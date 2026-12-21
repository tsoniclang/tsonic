import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Bindings } from "./scopes.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";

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
    private stack = new List<Shadow>();

    constructor(names: uint32) {
        this.visible = new Uint32Vector(names);
    }

    leave(this: mut<LexicalNames>, position: uint32): void {
        while (this.stack.count() !== 0 && this.stack.at(this.stack.count() - 1).end <= position) {
            const shadow = this.stack.pop();
            this.visible.replace(shadow.name, shadow.previous);
        }
    }

    resolve(name: uint32): uint32 {
        return name < this.visible.count() ? this.visible.at(name) : 0;
    }

    enter(this: mut<LexicalNames>, syntax: Syntax, owner: DeclarationId, block: NodeId,
        bindings: Bindings, reports: mut<Reports>, scope: NodeId): boolean {
        const definition = bindings.definition(owner);
        const outer = syntax.kind(definition) !== "ModuleConstant" && syntax.body(definition).index() === block.index();
        const end = syntax.subtreeEnd(block);
        for (let index: uint32 = 0; index < syntax.childCount(block); index += 1) {
            const item = syntax.child(block, index);
            const form = syntax.kind(item);
            if (form !== "Let" && form !== "Const" && form !== "UninitializedLet" && form !== "ArrowParameter") continue;
            const name = syntax.child(item, 0);
            const key = syntax.nameId(name).index();
            const previous = this.resolve(key);
            const parameter = outer ? bindings.valueParameter(owner, syntax.nameId(name)) : null;
            if (parameter !== null || (previous > scope.index() && previous <= end)) {
                const prior = parameter ?? new NodeId(previous - 1);
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(syntax.child(prior, 0))))) return false;
                continue;
            }
            this.stack.append(new Shadow(end, key, previous));
            while (this.visible.count() <= key) this.visible.append(0);
            this.visible.replace(key, item.index() + 1);
        }
        return true;
    }
}
