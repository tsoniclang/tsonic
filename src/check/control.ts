import { NodeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { BranchOutcome } from "./operations.js";

class Fork {
    readonly node: NodeId;
    readonly alternate: uint32;
    readonly end: uint32;
    readonly entersElse: boolean;
    leavesThen: boolean | null = null;

    constructor(syntax: Syntax, node: NodeId, entersElse: boolean) {
        this.node = node;
        this.end = syntax.subtreeEnd(node);
        this.alternate = syntax.childCount(node) === 3 ? syntax.child(node, 2).index() : this.end;
        this.entersElse = entersElse;
    }
}

export class Control {
    private readonly syntax: Syntax;
    private readonly end: uint32;
    private index: uint32;
    private branches = new List<Fork>();
    private reachable = true;

    constructor(syntax: Syntax, block: NodeId) {
        this.syntax = syntax;
        this.end = syntax.subtreeEnd(block);
        this.index = block.index() + 1;
    }

    live(): boolean { return this.reachable; }

    private branch(): Fork { return this.branches.at(this.branches.count() - 1); }

    point(this: mut<Control>): "Statement" | "Alternate" | "Join" | "End" {
        while (true) {
            if (this.branches.count() !== 0) {
                const branch = this.branch();
                const first = branch.leavesThen === null;
                const boundary = first ? branch.alternate : branch.end;
                if (this.index > boundary) throw new Error("Skipped branch edge");
                if (this.index === boundary) return first ? "Alternate" : "Join";
            }
            if (this.index === this.end) return "End";
            if (this.syntax.kind(this.statement()) !== "Block") return "Statement";
            this.index += 1;
        }
    }

    statement(): NodeId { return new NodeId(this.index); }
    selection(): NodeId { return this.branch().node; }

    advance(this: mut<Control>, terminal: boolean, outcome: BranchOutcome | null): void {
        const node = this.statement();
        if (terminal) this.reachable = false;
        if (outcome === null) {
            this.index = this.syntax.subtreeEnd(node);
            return;
        }
        this.branches.append(new Fork(this.syntax, node, this.reachable && outcome !== "Then" && outcome !== "Neither"));
        this.reachable = this.reachable && outcome !== "Else" && outcome !== "Neither";
        this.index = this.syntax.child(node, 1).index();
    }

    alternate(this: mut<Control>): void {
        const branch = this.branch();
        branch.leavesThen = this.reachable;
        this.reachable = branch.entersElse;
    }

    thenContinues(): boolean {
        const first = this.branch().leavesThen;
        if (first === null) throw new Error("Missing first branch");
        return first;
    }

    join(this: mut<Control>): void {
        this.reachable = this.thenContinues() || this.reachable;
        this.branches.pop();
    }
}
