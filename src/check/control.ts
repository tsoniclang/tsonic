import { NodeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { BranchOutcome } from "./operations.js";

class Block {
    readonly kind: "Block" = "Block";
    readonly node: NodeId;
    readonly end: uint32;
    readonly first: uint32;

    constructor(node: NodeId, end: uint32, first: uint32) {
        this.node = node;
        this.end = end;
        this.first = first;
    }
}

class Fork {
    readonly kind: "Fork" = "Fork";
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

class Loop {
    readonly kind: "Loop" = "Loop";
    readonly node: NodeId;
    readonly end: uint32;
    readonly entered: boolean;
    readonly skips: boolean;
    exits = false;
    steps = false;

    constructor(syntax: Syntax, node: NodeId, entered: boolean, skips: boolean) {
        this.node = node;
        this.end = syntax.subtreeEnd(node);
        this.entered = entered;
        this.skips = skips;
    }
}

export class Control {
    private readonly syntax: Syntax;
    private readonly end: uint32;
    private index: uint32;
    private pending = new List<Block | Fork | Loop>();
    private loops = new List<Loop>();
    private reachable = true;

    constructor(syntax: Syntax, block: NodeId) {
        this.syntax = syntax;
        this.end = syntax.subtreeEnd(block);
        this.index = block.index();
    }

    live(): boolean { return this.reachable; }

    private branch(): Fork {
        const frame = this.pending.at(this.pending.count() - 1);
        if (frame.kind !== "Fork") throw new Error("Expected pending branch");
        return frame;
    }

    point(): "Enter" | "Leave" | "Open" | "Back" | "Statement" | "Alternate" | "Join" | "End" {
        if (this.pending.count() !== 0) {
            const frame = this.pending.at(this.pending.count() - 1);
            const first = frame.kind === "Fork" && frame.leavesThen === null;
            const boundary = first ? frame.alternate : frame.end;
            if (this.index > boundary) throw new Error("Skipped control edge");
            if (this.index === boundary) return frame.kind === "Block" ? "Leave" : frame.kind === "Loop" ? "Back" : first ? "Alternate" : "Join";
        }
        if (this.index === this.end) return "End";
        const kind = this.syntax.kind(this.statement());
        if (kind === "While" || kind === "For") return "Open";
        return kind === "Block" ? "Enter" : "Statement";
    }

    loop(): NodeId | null {
        return this.loops.count() === 0 ? null : this.loops.at(this.loops.count() - 1).node;
    }

    open(this: mut<Control>, initialStop: boolean, outcome: BranchOutcome): void {
        const node = this.statement();
        const reached = this.reachable && !initialStop;
        const loop = new Loop(this.syntax, node, this.reachable, reached && (outcome === "Either" || outcome === "Else"));
        this.pending.append(loop);
        this.loops.append(loop);
        this.reachable = reached && (outcome === "Either" || outcome === "Then");
        this.index = this.syntax.loopBody(node).index();
    }

    jump(this: mut<Control>, kind: "Break" | "Continue"): void {
        if (!this.reachable) return;
        const loop = this.loops.at(this.loops.count() - 1);
        if (kind === "Break") loop.exits = true;
        else loop.steps = true;
    }

    stepLive(): boolean { return this.reachable || this.loops.at(this.loops.count() - 1).steps; }
    skips(): boolean { return this.loops.at(this.loops.count() - 1).skips; }

    close(this: mut<Control>, repeat: boolean): void {
        const loop = this.loops.pop();
        const frame = this.pending.pop();
        if (frame.kind !== "Loop" || loop.node.index() !== frame.node.index()) throw new Error("Wrong loop");
        this.reachable = repeat ? loop.entered : loop.skips || loop.exits;
        this.index = repeat ? loop.node.index() : loop.end;
    }

    enter(this: mut<Control>, first: uint32): void {
        const block = this.statement();
        this.pending.append(new Block(block, this.syntax.subtreeEnd(block), first));
        this.index += 1;
    }

    leave(this: mut<Control>): Block {
        const block = this.pending.pop();
        if (block.kind !== "Block" || block.end !== this.index) throw new Error("Expected closing block");
        return block;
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
        this.pending.append(new Fork(this.syntax, node, this.reachable && outcome !== "Then" && outcome !== "Neither"));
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
        this.pending.pop();
    }
}
