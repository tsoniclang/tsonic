
class View {
    x: borrow<int32, source>;
    constructor(source: int32) { this.x = source; }
}
class Stereo {
    left: borrow<int32, a>;
    right: borrow<int32, b>;
    constructor(a: int32, b: int32) { this.left = a; this.right = b; }
}
function identity(v: mut<View>): mut<View> { return v; }
function replace(v: mut<View>, n: int32): void {
            let local: int32 = 41;
            let dest: mut<View> = identity(v);
            dest = new View(local);
            const failure = 1 / n;
        }export function main(): void {}