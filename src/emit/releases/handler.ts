import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Assign, Handler, Protect, type Statement, Variable } from "../../tree/statement.js";
import { reference } from "../frame/expression.js";
import type { Endings } from "./ending.js";
import type { Frame } from "../frame/frame.js";

// What has to be released if an operation fails: the lists of all scopes that are left then, the inner one first. Equal ones have
// one number, and zero is nothing.
export class Signatures {
    private known: PairIndex;
    private lists: Uint32Vector;
    private rests: Uint32Vector;

    constructor() {
        this.known = new PairIndex();
        this.lists = new Uint32Vector(0xffff_ffff);
        this.rests = new Uint32Vector(0xffff_ffff);
        this.lists.append(0);
        this.rests.append(0);
    }

    // A nonempty list before the ones of the outer scopes.
    before(this: mut<Signatures>, list: uint32, rest: uint32): uint32 {
        const next = this.lists.count();
        const same = this.known.insert(list, rest, next);
        if (same !== null) return same;
        this.lists.append(list);
        this.rests.append(rest);
        return next;
    }

    // The lists of a signature, the inner one first.
    all(signature: uint32): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        for (let at = signature; at !== 0; at = this.rests.at(at)) result.append(this.lists.at(at));
        return move(result);
    }
}

// Statements one after the other that release the same if they fail share one `try`.
export class Attempts {
    // Zero outside of a `try`.
    signature: uint32;
    // The number for the finalizer around it, or zero.
    mark: uint32;
    // Whether a `try` is open.
    open: boolean;
    private start: uint32;

    constructor() {
        this.signature = 0;
        this.mark = 0;
        this.open = false;
        this.start = 0;
    }

    begin(this: mut<Attempts>, frame: mut<Frame>, signature: uint32, mark: uint32): void {
        // What is computed so far belongs before the `try`.
        frame.flush();
        this.signature = signature;
        this.mark = mark;
        this.open = true;
        this.start = frame.written();
    }

    // The statements of the `try` that is open. `releases` is what its handler does.
    end(this: mut<Attempts>, frame: mut<Frame>, releases: Endings): void {
        const inside = frame.cut(this.start);
        this.signature = 0;
        this.mark = 0;
        this.open = false;
        if (inside.count() === 0) throw new Error("Expected a statement in a protected group");
        const body = hoisted(frame, inside);
        guard(frame, body, releases);
    }
}

// On failure, run the releases and propagate the last error.
export function guard(frame: mut<Frame>, body: IdList<Statement>, releases: Endings): void {
    const failure = frame.link.tree.bindings.add(new Binding("failure"));
    const after = releases.failed(frame.link, failure);
    const handled = frame.link.tree.block(after);
    const block = frame.link.tree.block(body);
    frame.statement(new Protect(block, new Handler(failure, handled), null));
}

// A variable that is declared in the `try` is declared before it, because the code after the `try` uses it.
export function hoisted(frame: mut<Frame>, inside: IdList<Statement>): IdList<Statement> {
    let result = new IdList<Statement>();
    for (let position: uint32 = 0; position < inside.count(); position += 1) {
        const id: Id<Statement> = inside.at(position);
        const row = frame.link.tree.statementAt(id);
        if (!is<Variable>(row)) {
            result.append(id);
            continue;
        }
        frame.statement(new Variable(row.binding, row.type, null));
        const value = row.value;
        if (value === null) continue;
        const target = reference(frame.link.tree, row.binding);
        result.append(frame.link.tree.addStatement(new Assign(target, value)));
    }
    return move(result);
}
