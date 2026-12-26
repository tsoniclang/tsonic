import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Address, Method } from "../../tree/expression.js";
import { Flags } from "./flags.js";
import { type EdgeWay, wayCompleted, wayFailed, wayLeft } from "@core/bodies/edge";
import { ByFlag, Release } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Leave } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { is, move, type owned, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Exits } from "@program/targets/exits";
import { Releases } from "@program/targets/releases";
import { Assign, Branch, Evaluate, Guarded, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { Access, place } from "../values/place.js";
import { release } from "./release.js";

export class Ending {
    readonly frame: Frame;
    readonly lists: Releases;
    readonly exits: Exits;

    readonly flags: Flags;

    constructor(tree: mut<Tree>, code: Verified, frame: Frame, lists: owned<Releases>, exits: owned<Exits>) {
        this.frame = frame;
        this.flags = new Flags(code, lists, tree);
        this.lists = move(lists);
        this.exits = move(exits);
    }

    private list(tree: mut<Tree>, program: Program, code: Verified, first: uint32, out: mut<IdList<Statement>>): boolean {
        for (let list = first; list !== 0; list = this.lists.rest(list)) {
            const id = this.lists.first(list);
            const step = code.facts.releases.at(id);
            if (this.lists.fails(id)) return false;
            if (is<Release>(step)) {
                const value = place(tree, this.frame, program, code, new Access(step.place, false));
                if (value === null) return false;
                const root = code.body.rows.places.at(step.place).root;
                let owner = value;
                if (is<Id<Slot>>(root) && tree.bindings.at(this.frame.name(root)).manual) {
                    const address = tree.expressions.add(new Address(value, false, false));
                    owner = tree.expressions.add(new Method(address, "read"));
                }
                const action = tree.addStatement(release(program, step.type, owner));
                const when = step.when;
                if (!is<ByFlag>(when)) out.append(action);
                else {
                    let body = new IdList<Statement>();
                    if (this.flags.plan.readAgain(id)) body.append(this.flags.set(tree, when.flag, false));
                    body.append(action);
                    const condition = this.flags.value(tree, when.flag);
                    const yes = tree.block(body);
                    const no = tree.block(new IdList<Statement>());
                    out.append(tree.addStatement(new Branch(condition, yes, no)));
                }
            } else {
                let left = new IdList<Statement>();
                let right = new IdList<Statement>();
                if (!this.list(tree, program, code, this.lists.of(step.first), left)) return false;
                if (!this.list(tree, program, code, this.lists.of(step.second), right)) return false;
                const condition = this.flags.value(tree, step.flag);
                const yes = tree.block(left);
                const no = tree.block(right);
                out.append(tree.addStatement(new Branch(condition, yes, no)));
            }
        }
        return true;
    }

    private edge(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, way: EdgeWay): IdList<Statement> | null {
        let out = new IdList<Statement>();
        this.flags.on(tree, id, way, out);
        for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
            if (!this.exits.matters(exit)) continue;
            const row = code.facts.exits.at(exit);
            if (!row.edge.way.same(way)) continue;
            if (!this.list(tree, program, code, this.lists.of(row.releases), out)) return null;
        }
        return move(out);
    }

    needed(id: OperationId): boolean {
        return this.exits.first(id) !== null || this.flags.plan.changes(id) !== 0;
    }

    // A replacement releases its displaced value before storing. A jump runs
    // its scope exits before leaving. A failed call takes only its error edge.
    write(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, statement: Statement | null): Statement | null {
        const leaves = is<Leave>(code.body.rows.operations.at(id).operation);
        const previous = this.lists.of(code.facts.operations.at(id).previous);
        if (previous === 0 && !this.needed(id)) return statement;
        let before = new IdList<Statement>();
        if (!this.list(tree, program, code, previous, before)) return null;
        const ends = this.edge(tree, program, code, id, leaves ? wayLeft : wayCompleted);
        if (ends === null) return null;
        const failed = this.edge(tree, program, code, id, wayFailed);
        if (failed === null) return null;
        if (failed.count() !== 0 && !is<Assign>(statement) && !is<Evaluate>(statement)) return null;
        if (leaves) for (let i: uint32 = 0; i < ends.count(); i += 1) before.append(ends.at(i));
        const first = tree.block(before);
        const last = leaves ? null : tree.block(ends);
        const error = tree.block(failed);
        const action = statement === null ? null : tree.addStatement(statement);
        return new Guarded(first, action, last, error);
    }
}
