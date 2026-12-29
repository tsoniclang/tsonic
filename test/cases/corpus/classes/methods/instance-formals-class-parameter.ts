class Box<T> {
    shadow<T>(v: owned<T>): origins<T, v> { return move(v); }
    same(this: Box<T>, v: owned<T>): origins<T, v> { return move(v); }
    static same(v: string): string { return v.clone(); }
}
export function run(v: boolean): string {
    const b = new Box<boolean>();
    return b.same(v) ? Box.same("x") + `${b.shadow(7)}` : "no";
}