class Edge implements Copy { w: int32; constructor(w: int32) { this.w = w; } }
class Style implements Copy { edge: Edge; constructor(edge: owned<Edge>) { this.edge = edge; } }
export function run(): int32 {
    let style = new Style(new Edge(2));
    const all = style;
    const edge = style.edge;
    style.edge.w = 3;
    return all.edge.w * 10 + edge.w;
}
