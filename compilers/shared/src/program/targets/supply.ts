import type { IdList } from "../../base/identity/list.js";
import { TextIndex } from "../../base/text/text-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { ExternalKey } from "../../core/storage/key.js";
import { Error, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Program } from "../rows/program.js";

// Which of the links that the caller of a target gives belongs to each function without a body that is used. A function with
// type parameters has a row for each application, and all of them have one id.
export class Supply {
    // By function that is used: the number of its id.
    private numbers: Uint32Vector;
    // By number: the position of the first link plus one, and whether there is another one.
    private first: Uint32Vector;
    private repeats: Uint32Vector;

    // `links` has the id of each link. One for a function that is not used says nothing.
    constructor(program: Program, used: IdList<ExternalKey>, links: List<string>) {
        const count = used.count();
        let ids = new TextIndex(0xffff_fff0);
        this.numbers = zeros(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const number = ids.intern(program.rows.externals.at(used.at(position)).rules.id);
            if (number === null) {
                throw new Error("Too many functions without a body");
            }
            this.numbers.replace(position, number);
        }
        this.first = zeros(count);
        this.repeats = zeros(count);
        for (let position: uint32 = 0; position < rowCount(links); position += 1) {
            const found = ids.lookup(rowAt(links, position));
            if (found === null) {
                continue;
            }
            if (this.first.at(found) === 0) {
                this.first.replace(found, position + 1);
            } else {
                this.repeats.replace(found, 1);
            }
        }
    }

    // The position in `links` of the one for this position of `used`, or null without one.
    at(position: uint32): uint32 | null {
        const found = this.first.at(this.numbers.at(position));
        return found === 0 ? null : found - 1;
    }

    // Whether there are two links for it.
    repeated(position: uint32): boolean {
        return this.repeats.at(this.numbers.at(position)) !== 0;
    }
}
