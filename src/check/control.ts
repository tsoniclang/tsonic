import { NodeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import type { Syntax } from "../syntax/tree.js";
import type { BranchOutcome } from "./operations.js";

const nextStatement: uint32 = 1;
const loopBreak: uint32 = 2;
const nextOrBreak: uint32 = 4;

function terminalProof(proof: uint32): uint32 {
    return (proof & loopBreak) === 0 ? 0 : loopBreak | nextOrBreak;
}

class Block {
    readonly kind: "Block";
    readonly node: NodeId;
    readonly end: uint32;
    readonly first: uint32;

    constructor(node: NodeId, end: uint32, first: uint32) {
        this.kind = "Block";
        this.node = node;
        this.end = end;
        this.first = first;
    }
}

class Protection {
    readonly kind: "Protection";
    readonly node: NodeId;
    readonly priorProof: uint32;
    body: NodeId;
    end: uint32;

    constructor(syntax: Syntax, node: NodeId, proof: uint32) {
        this.kind = "Protection";
        this.node = node;
        this.priorProof = proof;
        this.body = syntax.tryBody(node);
        this.end = syntax.subtreeEnd(this.body);
    }
}

class Fork {
    readonly kind: "Fork";
    readonly node: NodeId;
    readonly alternate: uint32;
    readonly end: uint32;
    readonly entersElse: boolean;
    readonly pending: boolean;
    readonly priorProof: uint32;
    thenProof: uint32;
    leavesThen: boolean | null;

    constructor(syntax: Syntax, node: NodeId, entersElse: boolean, pending: boolean, priorProof: uint32) {
        this.kind = "Fork";
        this.thenProof = 0;
        this.leavesThen = null;
        this.node = node;
        this.priorProof = priorProof;
        this.pending = pending;
        this.end = syntax.subtreeEnd(node);
        this.alternate = syntax.childCount(node) === 3 ? syntax.child(node, 2).index() : this.end;
        this.entersElse = entersElse;
    }
}

class Loop {
    readonly kind: "Loop";
    readonly node: NodeId;
    readonly end: uint32;
    readonly entered: boolean;
    readonly skips: boolean;
    readonly pending: boolean;
    readonly priorProof: uint32;
    exits: boolean;
    steps: boolean;

    constructor(syntax: Syntax, node: NodeId, entered: boolean, skips: boolean, pending: boolean, priorProof: uint32) {
        this.kind = "Loop";
        this.exits = false;
        this.steps = false;
        this.priorProof = priorProof;
        this.pending = pending;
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
    private pending: List<Block | Fork | Loop | Protection>;
    private loops: List<Loop>;
    private reachable: boolean;
    private proof: uint32;

    constructor(syntax: Syntax, block: NodeId) {
        this.pending = createList<Block | Fork | Loop | Protection>();
        this.loops = createList<Loop>();
        this.reachable = true;
        this.proof = nextStatement | nextOrBreak;
        this.syntax = syntax;
        this.end = syntax.subtreeEnd(block);
        this.index = block.index();
    }

    live(): boolean { return this.reachable; }

    provesFallthrough(): boolean { return (this.proof & nextStatement) !== 0; }

    private branch(): Fork {
        const frame = rowAt(this.pending, rowCount(this.pending) - 1);
        if (frame.kind !== "Fork") throw new Error("Expected pending branch");
        return frame;
    }

    point(): "Protect" | "Handler" | "Enter" | "Leave" | "Open" | "Back" | "Statement" | "Alternate" | "Join" | "End" {
        if (rowCount(this.pending) !== 0) {
            const frame = rowAt(this.pending, rowCount(this.pending) - 1);
            const first = frame.kind === "Fork" && frame.leavesThen === null;
            const boundary = first ? frame.alternate : frame.end;
            if (this.index > boundary) throw new Error("Skipped control edge");
            if (this.index === boundary && frame.kind === "Protection") return "Handler";
            if (this.index === boundary) return frame.kind === "Block" ? "Leave" : frame.kind === "Loop" ? "Back" : first ? "Alternate" : "Join";
        }
        if (this.index === this.end) return "End";
        const kind = this.syntax.kind(this.statement());
        if (kind === "Try") return "Protect";
        if (kind === "While" || kind === "For") return "Open";
        return kind === "Block" ? "Enter" : "Statement";
    }

    protect(this: mut<Control>): void {
        const region = new Protection(this.syntax, this.statement(), this.proof);
        appendRow(this.pending, region);
        this.index = region.body.index();
    }

    handler(this: mut<Control>): mut<Protection> {
        let frame = editLast(this.pending);
        if (frame.kind !== "Protection") throw new Error("Missing protected region");
        return frame;
    }

    section(this: mut<Control>, body: NodeId | null, live: boolean): void {
        let region = this.handler();
        this.reachable = live;
        this.proof = (live ? region.priorProof : terminalProof(region.priorProof)) | terminalProof(this.proof);
        if (body === null) {
            this.index = this.syntax.subtreeEnd(region.node);
            popRow(this.pending);
        } else {
            region.body = body;
            region.end = this.syntax.subtreeEnd(body);
            this.index = body.index();
        }
    }

    loop(): NodeId | null {
        return rowCount(this.loops) === 0 ? null : rowAt(this.loops, rowCount(this.loops) - 1).node;
    }

    open(this: mut<Control>, initialStop: boolean, outcome: BranchOutcome, pending: boolean = false): void {
        const node = this.statement();
        const reached = this.reachable && !initialStop;
        const loop = new Loop(this.syntax, node, this.reachable, reached && (outcome === "Either" || outcome === "Else"),
            pending && outcome === "Either", this.proof);
        appendRow(this.pending, loop);
        appendRow(this.loops, loop);
        this.reachable = reached && (outcome === "Either" || outcome === "Then");
        this.proof = this.reachable ? nextStatement | nextOrBreak : 0;
        this.index = this.syntax.loopBody(node).index();
    }

    jump(this: mut<Control>, kind: "Break" | "Continue"): void {
        if (!this.reachable) return;
        this.resumeJump(kind);
    }

    resumeJump(this: mut<Control>, kind: "Break" | "Continue"): void {
        let loop = editLast(this.loops);
        if (kind === "Break") {
            loop.exits = true;
            if ((this.proof & nextOrBreak) !== 0) this.proof = loopBreak | nextOrBreak;
        } else loop.steps = true;
    }

    stepLive(): boolean { return this.reachable || rowAt(this.loops, rowCount(this.loops) - 1).steps; }
    skips(): boolean { return rowAt(this.loops, rowCount(this.loops) - 1).skips; }

    close(this: mut<Control>, repeat: boolean): void {
        const loop = popRow(this.loops);
        const frame = popRow(this.pending);
        if (frame.kind !== "Loop" || loop.node.index() !== frame.node.index()) throw new Error("Wrong loop");
        this.reachable = repeat ? loop.entered : loop.skips || loop.exits;
        const exits = (loop.skips && !loop.pending) || (this.proof & loopBreak) !== 0;
        this.proof = repeat || exits ? loop.priorProof : terminalProof(loop.priorProof);
        this.index = repeat ? loop.node.index() : loop.end;
    }

    enter(this: mut<Control>, first: uint32): void {
        const block = this.statement();
        appendRow(this.pending, new Block(block, this.syntax.subtreeEnd(block), first));
        this.index += 1;
    }

    leave(this: mut<Control>): Block {
        const block = popRow(this.pending);
        if (block.kind !== "Block" || block.end !== this.index) throw new Error("Expected closing block");
        return block;
    }

    statement(): NodeId { return new NodeId(this.index); }
    selection(): NodeId { return this.branch().node; }

    advance(this: mut<Control>, terminal: boolean, outcome: BranchOutcome | null, pending: boolean = false): void {
        const node = this.statement();
        if (terminal) {
            this.reachable = false;
            this.proof = terminalProof(this.proof);
        }
        if (outcome === null) {
            this.index = this.syntax.subtreeEnd(node);
            return;
        }
        appendRow(this.pending, new Fork(this.syntax, node, this.reachable && outcome !== "Then" && outcome !== "Neither",
            pending && outcome === "Either", this.proof));
        this.reachable = this.reachable && outcome !== "Else" && outcome !== "Neither";
        if (!this.reachable) this.proof = terminalProof(this.proof);
        this.index = this.syntax.child(node, 1).index();
    }

    alternate(this: mut<Control>): void {
        const branch = this.branch();
        branch.leavesThen = this.reachable;
        branch.thenProof = this.proof;
        this.proof = branch.entersElse ? branch.priorProof : terminalProof(branch.priorProof);
        this.reachable = branch.entersElse;
    }

    thenContinues(): boolean {
        const first = this.branch().leavesThen;
        if (first === null) throw new Error("Missing first branch");
        return first;
    }

    join(this: mut<Control>): void {
        const branch = this.branch();
        this.proof = branch.pending ? branch.thenProof & this.proof : branch.thenProof | this.proof;
        this.reachable = this.thenContinues() || this.reachable;
        popRow(this.pending);
    }
}
