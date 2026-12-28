import { Map } from "../collections";
import { Position, slice } from "../text/positions";
import { groupIndex } from "./program";
import { Span } from "./work";

export class Hit {
    readonly text: string;
    readonly start: Position;
    readonly end: Position;
    private readonly names: Map<string, uint32>;
    private readonly captures: (Span | null)[];

    constructor(labels: Map<string, uint32>, text: string, start: Position, end: Position, captures: owned<(Span | null)[]>) {
        this.text = text;
        this.start = start;
        this.end = end;
        this.captures = move(captures);
        let names = new Map<string, uint32>();
        for (const entry of labels) names.set(entry.key, entry.value);
        this.names = move(names);
    }

    range(index: string | uint32): Span | null {
        return this.captures[groupIndex(this.names, this.captures.len() - 1, index)];
    }

    group(index: string | uint32): string | null {
        const span = this.range(index);
        return span === null ? null : this.text.slice(span.start, span.end);
    }
}
