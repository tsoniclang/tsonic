import { comptime, where } from "lang:comptime";
function slides(size: uint32, window: uint32, step: uint32): boolean {
    if (step === 0 || size < window || (size - window) % step !== 0) {
        throw new Error("Window does not slide evenly");
    }
    return true;
}
class Convolution<Size extends comptime<uint32>, Window extends comptime<uint32>,
    Step extends comptime<uint32> & where<slides, Size, Window, Step>> {
    count(): uint32 { return 1 + (Size - Window) / Step; }
}
export function run(): uint32 { return new Convolution<9, 3, 2>().count(); }
