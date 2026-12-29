import type { Projection } from "../tree/publication.js";
import { converted } from "./native.js";

export function sequence(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const item = shape.fields[0];
    const view = `${slot.spelling}<${slot.type.item}, ${slot.type.itemPolicy}, ${item.native}>`;
    const value = converted(item, "item");
    lines.push(`    internal static ${slot.native} Export(${slot.type.keyword} source) =>`);
    lines.push(`        source.Project(static input => new ${view}(input, static item => ${value}));`);
}
