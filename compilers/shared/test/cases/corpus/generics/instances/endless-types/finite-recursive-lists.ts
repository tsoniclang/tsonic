class Tree<T> {
    value: origins<T, value>;
    children: origins<Tree<T>[], children>;
    constructor(value: owned<T>, children: owned<Tree<T>[]>) {
        this.value = move(value);
        this.children = move(children);
    }
}
export function run(n: int32): int32 {
    const root = new Tree<int32>(n, [new Tree<int32>(n + 1, [])]);
    return root.value + root.children[0].value;
}
