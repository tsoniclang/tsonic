// What the command or a target finds in the files of a package.
import { Fields } from "../settings/fields";
import { Span, Wrong } from "../settings/value";
import { Place, placeIn } from "./place";

// A file as the command has read it. `path` is for messages.
export class FileText {
    readonly path: string;
    readonly text: string;

    constructor(path: owned<string>, text: owned<string>) {
        this.path = path;
        this.text = text;
    }
}

export class Location implements Copy {
    readonly path: string;
    readonly place: Place | null;

    constructor(path: owned<string>, place: Place | null) {
        this.path = path;
        this.place = place;
    }
}

export class Finding {
    readonly path: string;
    readonly place: Place | null;
    readonly code: string;
    readonly sentence: string;
    readonly related: Location | null;

    constructor(
        path: owned<string>,
        place: Place | null,
        code: owned<string>,
        sentence: owned<string>,
        related: Location | null,
    ) {
        this.path = path;
        this.place = place;
        this.code = code;
        this.sentence = sentence;
        this.related = related;
    }
}

export class Findings {
    rows: Finding[];

    constructor() {
        this.rows = [];
    }

    none(): boolean {
        return this.rows.len() === 0;
    }

    add(this: mut<Findings>, path: string, code: string, sentence: string): void {
        this.rows.push(new Finding(path, null, code, sentence, null));
    }

    at(this: mut<Findings>, file: FileText, code: string, span: Span, sentence: string): void {
        this.rows.push(new Finding(file.path, placeIn(file.text, span.start), code, sentence, null));
    }

    wrong(this: mut<Findings>, file: FileText, wrong: Wrong): void {
        const related = wrong.related;
        const other = related === null ? null : new Location(file.path, placeIn(file.text, related.start));
        this.rows.push(new Finding(file.path, placeIn(file.text, wrong.at.start), wrong.code, wrong.sentence, other));
    }

    // All mistakes of the fields in the order of their places. The result says whether there is none.
    fields(this: mut<Findings>, file: FileText, fields: Fields): boolean {
        let after: uint32 | null = null;
        for (let count: uint32 = 0; count < fields.wrongs.len();) {
            const next = following(fields.wrongs, after);
            if (next === null) {
                break;
            }
            for (const wrong of fields.wrongs) {
                if (wrong.at.start !== next) {
                    continue;
                }
                this.wrong(file, wrong);
                count += 1;
            }
            after = next;
        }
        return fields.wrongs.len() === 0;
    }
}

// The first place behind another one.
function following(wrongs: Wrong[], after: uint32 | null): uint32 | null {
    let found: uint32 | null = null;
    for (const wrong of wrongs) {
        const start = wrong.at.start;
        if (after !== null && start <= after) {
            continue;
        }
        if (found === null || start < found) {
            found = start;
        }
    }
    return found;
}
