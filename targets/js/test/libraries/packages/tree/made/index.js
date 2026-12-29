export default function grow(depth) {
    const node = { value: depth, children: [] };
    if (depth > 0) node.children.push(...[grow(depth - 1), grow(depth - 1)].map(child => Object.assign(child, { parent: node })));
    return node;
}
export function walk(node, { enter, order }) {
    const go = () => node.children.reduce((sum, child) => sum + walk(child, { enter, order }), 0);
    const below = order === "after" ? go() : null;
    if (enter?.(node) === false) return 0;
    return 1 + (below ?? go());
}
export const same = (a, b) => a === b;
