import type { Node, Walk } from "./types.js";
export type { Node } from "./types.js";
export type { Walk as Walker } from "./types.js";
declare function grow(depth: number): Node;
export default grow;
export declare function walk(node: Node, walk: Walk): number;
export declare function same(a: Node, b: Node): boolean;
