import { legacyKind, legacyLoopBody, legacyTryBody, type SyntaxForm, formBlock, formBreak, formContinue,
    formFor, formTry, formWhile } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { type borrow, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import type { Syntax } from "../syntax/tree.js";

export class BranchOutcome implements ImplicitlyCopyable {
    readonly first: boolean;
    readonly second: boolean;

    constructor(first: boolean, second: boolean) {
        this.first = first;
        this.second = second;
    }

    allows(truth: boolean): boolean { return truth ? this.first : this.second; }
    both(): boolean { return this.first && this.second; }
    neither(): boolean { return !this.first && !this.second; }
}

export const thenOnly = new BranchOutcome(true, false);
export const elseOnly = new BranchOutcome(false, true);
export const eitherArm = new BranchOutcome(true, true);
export const neitherArm = new BranchOutcome(false, false);

export function branchOutcome(first: boolean, second: boolean): BranchOutcome {
    return first ? second ? eitherArm : thenOnly : second ? elseOnly : neitherArm;
}

export class ExitReason implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 6) throw new Error("Unknown completion reason");
        this.code = code;
    }

    same(other: ExitReason): boolean { return this.code === other.code; }
    jumps(): boolean { return this.same(exitBreak) || this.same(exitContinue); }
}

export const exitThrow = new ExitReason(0);
export const exitClose = new ExitReason(1);
export const exitBreak = new ExitReason(2);
export const exitContinue = new ExitReason(3);
export const exitNormal = new ExitReason(4);
export const exitReturn = new ExitReason(5);
export const exitNoReturn = new ExitReason(6);

export function jumpExit(form: SyntaxForm): ExitReason | null {
    if (form.same(formBreak)) return exitBreak;
    if (form.same(formContinue)) return exitContinue;
    return null;
}

const nextStatement: uint32 = 1;
const loopBreak: uint32 = 2;
const nextOrBreak: uint32 = 4;

function terminalProof(proof: uint32): uint32 {
    return (proof & loopBreak) === 0 ? 0 : loopBreak | nextOrBreak;
}

// Only this module constructs control points. Their ordinals are local
// to the cursor and do not encode syntax or public operation kinds.
class ControlPoint implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 9) throw new Error("Unknown control point");
        this.code = code;
    }

    same(other: ControlPoint): boolean { return this.code === other.code; }
}

export const endBody = new ControlPoint(0);
export const enterBlock = new ControlPoint(1);
export const leaveBlock = new ControlPoint(2);
export const openLoop = new ControlPoint(3);
export const backEdge = new ControlPoint(4);
export const alternateBranch = new ControlPoint(5);
export const joinBranch = new ControlPoint(6);
export const startTry = new ControlPoint(7);
export const handleSection = new ControlPoint(8);
export const nextSource = new ControlPoint(9);

class Block implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly first: uint32;
    readonly outer: ControlPoint;
    readonly limit: uint32;

    constructor(node: NodeId, first: uint32, outer: ControlPoint, limit: uint32) {
        this.node = node;
        this.first = first;
        this.outer = outer;
        this.limit = limit;
    }
}

class Protection {
    readonly node: NodeId;
    readonly priorProof: uint32;
    readonly outer: ControlPoint;
    readonly limit: uint32;
    body: NodeId;

    constructor(node: NodeId, body: NodeId, proof: uint32, outer: ControlPoint, limit: uint32) {
        this.node = node;
        this.body = body;
        this.priorProof = proof;
        this.outer = outer;
        this.limit = limit;
    }
}

class Fork {
    readonly node: NodeId;
    readonly outer: ControlPoint;
    readonly limit: uint32;
    readonly entersElse: boolean;
    readonly pending: boolean;
    readonly priorProof: uint32;
    thenProof: uint32;
    leavesThen: boolean;

    constructor(node: NodeId, entersElse: boolean, pending: boolean, priorProof: uint32, outer: ControlPoint, limit: uint32) {
        this.node = node;
        this.outer = outer;
        this.limit = limit;
        this.thenProof = 0;
        this.leavesThen = false;
        this.priorProof = priorProof;
        this.pending = pending;
        this.entersElse = entersElse;
    }
}

class Loop {
    readonly node: NodeId;
    readonly outer: ControlPoint;
    readonly limit: uint32;
    readonly entered: boolean;
    readonly skips: boolean;
    readonly pending: boolean;
    readonly priorProof: uint32;
    exits: boolean;
    steps: boolean;

    constructor(node: NodeId, entered: boolean, skips: boolean, pending: boolean, priorProof: uint32, outer: ControlPoint, limit: uint32) {
        this.exits = false;
        this.steps = false;
        this.priorProof = priorProof;
        this.pending = pending;
        this.node = node;
        this.outer = outer;
        this.limit = limit;
        this.entered = entered;
        this.skips = skips;
    }
}

export class Control {
    private limit: uint32;
    private edge: ControlPoint;
    private index: uint32;
    private blocks: List<Block>;
    private loops: List<Loop> | null;
    private branches: List<Fork> | null;
    private regions: List<Protection> | null;
    private reachable: boolean;
    private proof: uint32;

    constructor(syntax: Syntax, block: NodeId) {
        this.blocks = createList<Block>();
        this.loops = null;
        this.branches = null;
        this.regions = null;
        this.reachable = true;
        this.proof = nextStatement | nextOrBreak;
        this.limit = syntax.subtreeEnd(block);
        this.edge = endBody;
        this.index = block.position;
    }

    live(): boolean { return this.reachable; }
    provesFallthrough(): boolean { return (this.proof & nextStatement) !== 0; }

    point(syntax: Syntax): ControlPoint {
        if (this.index > this.limit) throw new Error("Skipped control edge");
        if (this.index === this.limit) return this.edge;
        const kind = legacyKind(syntax, this.statement());
        if (kind.same(formTry)) return startTry;
        if (kind.same(formWhile) || kind.same(formFor)) return openLoop;
        return kind.same(formBlock) ? enterBlock : nextSource;
    }

    protect(this: mut<Control>, syntax: Syntax): void {
        const node = this.statement();
        const body = legacyTryBody(syntax, node);
        if (this.regions === null) this.regions = createList<Protection>();
        appendRow(this.regions, new Protection(node, body, this.proof, this.edge, this.limit));
        this.index = body.position;
        this.edge = handleSection;
        this.limit = syntax.subtreeEnd(body);
    }

    handler(): borrow<Protection> {
        if (this.regions === null || !this.edge.same(handleSection)) throw new Error("Missing protected region");
        return rowAt(this.regions, rowCount(this.regions) - 1);
    }

    section(this: mut<Control>, syntax: Syntax, body: NodeId | null, live: boolean): void {
        if (this.regions === null || !this.edge.same(handleSection)) throw new Error("Missing protected region");
        const prior = rowAt(this.regions, rowCount(this.regions) - 1).priorProof;
        this.reachable = live;
        this.proof = (live ? prior : terminalProof(prior)) | terminalProof(this.proof);
        if (body === null) {
            const region = popRow(this.regions);
            this.index = syntax.subtreeEnd(region.node);
            this.edge = region.outer;
            this.limit = region.limit;
        } else {
            editLast(this.regions).body = body;
            this.limit = syntax.subtreeEnd(body);
            this.index = body.position;
        }
    }

    loop(): NodeId | null {
        return this.loops === null || rowCount(this.loops) === 0 ? null : rowAt(this.loops, rowCount(this.loops) - 1).node;
    }

    open(this: mut<Control>, syntax: Syntax, initialStop: boolean, outcome: BranchOutcome, pending: boolean): void {
        const node = this.statement();
        const reached = this.reachable && !initialStop;
        if (this.loops === null) this.loops = createList<Loop>();
        appendRow(this.loops, new Loop(node, this.reachable, reached && outcome.second,
            pending && outcome.both(), this.proof, this.edge, this.limit));
        this.edge = backEdge;
        this.limit = syntax.subtreeEnd(node);
        this.reachable = reached && outcome.first;
        this.proof = this.reachable ? nextStatement | nextOrBreak : 0;
        this.index = legacyLoopBody(syntax, node).position;
    }

    jump(this: mut<Control>, kind: ExitReason): void {
        if (this.reachable) this.resumeJump(kind);
    }

    resumeJump(this: mut<Control>, kind: ExitReason): void {
        if (this.loops === null) throw new Error("Jump outside loop");
        let loop = editLast(this.loops);
        if (kind.same(exitBreak)) {
            loop.exits = true;
            if ((this.proof & nextOrBreak) !== 0) this.proof = loopBreak | nextOrBreak;
        } else if (kind.same(exitContinue)) loop.steps = true;
        else throw new Error("Expected a loop exit");
    }

    private activeLoop(): borrow<Loop> {
        if (this.loops === null) throw new Error("Missing loop");
        return rowAt(this.loops, rowCount(this.loops) - 1);
    }

    stepLive(): boolean { return this.reachable || this.activeLoop().steps; }
    skips(): boolean { return this.activeLoop().skips; }

    close(this: mut<Control>, repeat: boolean): void {
        if (this.loops === null || !this.edge.same(backEdge)) throw new Error("Wrong loop");
        const loop = popRow(this.loops);
        this.reachable = repeat ? loop.entered : loop.skips || loop.exits;
        const exits = (loop.skips && !loop.pending) || (this.proof & loopBreak) !== 0;
        this.proof = repeat || exits ? loop.priorProof : terminalProof(loop.priorProof);
        this.index = repeat ? loop.node.position : this.limit;
        this.edge = loop.outer;
        this.limit = loop.limit;
    }

    enter(this: mut<Control>, syntax: Syntax, first: uint32): void {
        const block = this.statement();
        appendRow(this.blocks, new Block(block, first, this.edge, this.limit));
        this.limit = syntax.subtreeEnd(block);
        this.edge = leaveBlock;
        this.index += 1;
    }

    leave(this: mut<Control>): Block {
        if (!this.edge.same(leaveBlock) || this.limit !== this.index) throw new Error("Expected closing block");
        const block = popRow(this.blocks);
        this.edge = block.outer;
        this.limit = block.limit;
        return block;
    }

    statement(): NodeId { return new Id<Node>(this.index); }

    private branch(): borrow<Fork> {
        if (this.branches === null || (!this.edge.same(alternateBranch) && !this.edge.same(joinBranch))) {
            throw new Error("Expected pending branch");
        }
        return rowAt(this.branches, rowCount(this.branches) - 1);
    }

    selection(): NodeId { return this.branch().node; }

    advance(this: mut<Control>, syntax: Syntax, terminal: boolean, outcome: BranchOutcome | null, pending: boolean): void {
        const node = this.statement();
        if (terminal) {
            this.reachable = false;
            this.proof = terminalProof(this.proof);
        }
        if (outcome === null) {
            this.index = syntax.subtreeEnd(node);
            return;
        }
        if (this.branches === null) this.branches = createList<Fork>();
        appendRow(this.branches, new Fork(node, this.reachable && outcome.second,
            pending && outcome.both(), this.proof, this.edge, this.limit));
        this.edge = alternateBranch;
        this.limit = syntax.childCount(node) === 3 ? syntax.child(node, 2).position : syntax.subtreeEnd(node);
        this.reachable = this.reachable && outcome.first;
        if (!this.reachable) this.proof = terminalProof(this.proof);
        this.index = syntax.child(node, 1).position;
    }

    alternate(this: mut<Control>, syntax: Syntax): void {
        if (this.branches === null || !this.edge.same(alternateBranch)) throw new Error("Expected first branch");
        let branch = editLast(this.branches);
        branch.leavesThen = this.reachable;
        branch.thenProof = this.proof;
        this.proof = branch.entersElse ? branch.priorProof : terminalProof(branch.priorProof);
        this.reachable = branch.entersElse;
        this.limit = syntax.subtreeEnd(branch.node);
        this.edge = joinBranch;
    }

    thenContinues(): boolean {
        if (!this.edge.same(joinBranch)) throw new Error("Missing first branch");
        return this.branch().leavesThen;
    }

    join(this: mut<Control>): void {
        if (this.branches === null || !this.edge.same(joinBranch)) throw new Error("Missing branch");
        const branch = popRow(this.branches);
        this.proof = branch.pending ? branch.thenProof & this.proof : branch.thenProof | this.proof;
        this.reachable = branch.leavesThen || this.reachable;
        this.edge = branch.outer;
        this.limit = branch.limit;
    }
}
