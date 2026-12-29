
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
function pair(a: int32, b: int32): origins<Stereo, { left: a; right: b }> {
        return new Stereo(b, a);
    }export function main(): void {}