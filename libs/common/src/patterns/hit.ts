import { Position, slice } from "../text/positions";
import type { Name } from "./program";
import { Span, type Capture } from "./work";

export class Hit {
    readonly text: string;
    readonly start: Position;
    readonly end: Position;
    private readonly captures: Capture[];

    constructor(labels: Slice<Name>, text: string, captures: owned<Capture[]>) {
        const whole = captures[0].span;
        if (whole === null) {
            throw new Error("Missing whole match");
        }
        for (const label of labels) {
            captures[label.index].name = label.key;
        }
        this.text = text;
        this.start = whole.start;
        this.end = whole.end;
        this.captures = move(captures);
    }

    range(index: string | uint32): Span | null {
        if (is<uint32>(index)) {
            if (index < this.captures.len()) {
                return this.captures[index].span;
            }
        } else {
            for (const capture of this.captures) {
                const name = capture.name;
                if (name !== null && name === index) {
                    return capture.span;
                }
            }
        }
        throw new Error("The pattern has no such group");
    }

    group(index: string | uint32): string | null {
        const span = this.range(index);
        return span === null ? null : this.text.slice(span.start, span.end);
    }
}
