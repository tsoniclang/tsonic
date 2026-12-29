export class Pair<T, U> {
    left: origins<T, x>;
    right: origins<U, y>;
    constructor(x: owned<T>, y: owned<U>) { this.left = move(x); this.right = move(y); }
}