import { parse, stringify } from "./json.ts";
class Vec<N extends comptime<uint32>> {
    items: int32[N];
    constructor(items: owned<int32[N]>) { this.items = move(items); }
}
class Menu {
    title: string;
    children: Menu[];
    constructor(children: owned<Menu[]>, title: string) {
        this.title = title;
        this.children = move(children);
    }
}
class Point { x: int32; constructor(x: int32) { this.x = x; } }
class Adjust { x: int32; constructor(x: int32) { this.x = x + 1; } }
export function staticArgument(): string {
    const v = parse<Vec<3>>("{\"items\":[1,2,3]}");
    return stringify<Vec<3>>(v);
}
export function menu(): string {
    const v = parse<Menu>("{\"title\":\"File\",\"children\":[{\"title\":\"Open\",\"children\":[]}]}");
    return stringify<Menu>(v);
}
export function sourceClass(): string {
    const v = parse<Point>("{\"x\":8}");
    return stringify<Point>(v);
}
export function transformingConstructor(): string {
    const v = parse<Adjust>("{\"x\":1}");
    return stringify<Adjust>(v);
}