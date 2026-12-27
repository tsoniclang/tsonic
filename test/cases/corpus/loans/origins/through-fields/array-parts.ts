class Stereo implements ImplicitlyCopyable {
    left: borrow<int32, first>;
    right: borrow<int32, second>;
    constructor(first: int32, second: int32) { this.left = first; this.right = second; }
}
export function run(a: int32, b: int32): int32 {
    const inputs: Stereo[2] = [new Stereo(a, b), new Stereo(b, a)];
    const [first, ...tail] = move(inputs);
    return first.left * 1000 + first.right * 100 + tail[0].left * 10 + tail[0].right;
}