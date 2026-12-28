import { Position, start } from "../text/positions";
import { Pattern } from "./program";
import { Work } from "./work";
import { unicode } from "./unicode";
import { run } from "./machine";
import { translate } from "./translate";
import { Hit } from "./hit";

export class Search {
    private readonly pattern: Pattern;

    constructor(source: string, flags: string) {
        this.pattern = translate(source, flags);
    }

    find(text: string, from: Position): Hit | null {
        from.compare(start(text));
        let at = from;
        while (true) {
            let work = new Work(at, this.pattern.captures);
            if (run(unicode, this.pattern, work)) {
                const end = work.at;
                const groups = move(work.captures);
                work.captures = [];
                return new Hit(this.pattern.names, text, at, end, move(groups));
            }
            const after = at.next();
            if (after === null) return null;
            at = after;
        }
    }
}

export function test(source: string, flags: string, text: string): boolean {
    const search = new Search(source, flags);
    return search.find(text, start(text)) !== null;
}
