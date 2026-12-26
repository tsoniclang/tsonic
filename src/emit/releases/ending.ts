import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { type EdgeWay, wayCompleted, wayFailed, wayLeft } from "@core/bodies/edge";
import { ByFlag, Release } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Leave } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { is, move, type mut, type uint32 } from "@platform/core";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { Exits } from "@program/targets/exits";
import { Releases } from "@program/targets/releases";
import type { Layout } from "../../layout/layout.js";
import { Assign, Evaluate, Guarded, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { Access, place } from "../values/place.js";
import { release } from "./release.js";

export class Ending {
    readonly frame: Frame;
    readonly lists: Releases;
    readonly exits: Exits;

    constructor(program: Program, code: Verified, layout: Layout, frame: Frame) {
        this.frame = frame;
        const kept = zeros(code.facts.releases.count());
        this.lists = new Releases(code, layout.releasing, kept);
        const outline = new Outline(code.body);
        this.exits = new Exits(code, program.types, layout.releasing, this.lists, outline);
    }

    private list(tree: mut<Tree>, program: Program, code: Verified, first: uint32, out: mut<IdList<Statement>>): boolean {
        for (let list = first; list !== 0; list = this.lists.rest(list)) {
            const step = code.facts.releases.at(this.lists.first(list));
            if (!is<Release>(step) || is<ByFlag>(step.when) || this.lists.throws(list)) return false;
            const value = place(tree, this.frame, program, code, new Access(step.place, false));
            if (value === null) return false;
            out.append(tree.addStatement(release(program, step.type, value)));
        }
        return true;
    }

    private edge(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, way: EdgeWay): IdList<Statement> | null {
        let out = new IdList<Statement>();
        for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
            if (!this.exits.matters(exit)) continue;
            const row = code.facts.exits.at(exit);
            if (!row.edge.way.same(way)) continue;
            if (!this.list(tree, program, code, this.lists.of(row.releases), out)) return null;
        }
        return move(out);
    }

    // A replacement releases its displaced value before storing. A jump runs
    // its scope exits before leaving. A failed call takes only its error edge.
    write(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, statement: Statement | null): Statement | null {
        const leaves = is<Leave>(code.body.rows.operations.at(id).operation);
        const previous = this.lists.of(code.facts.operations.at(id).previous);
        if (previous === 0 && this.exits.first(id) === null) return statement;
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
