class T {
    value: () => int32;
    constructor() {}
    all(this: mut<T>): mut<(() => int32)[]> {}
    turn(this: mut<T>): void { const f = this.all().pop(); if (f !== null) this.all().push(move(f)); }
}