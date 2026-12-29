import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const marks = gpu.empty<uint32>(513);
    gpu.each(0, at => at.fail("empty"));
    gpu.each(513, at => {
        at.cells(marks).add(at.index, 1);
    });
    gpu.eachPlane(19, 27, at => {
        at.cells(marks).add(at.global.y * 19 + at.global.x, 2);
    });
    gpu.eachSpace(3, 9, 19, at => {
        const i = (at.global.z * 9 + at.global.y) * 3 + at.global.x;
        if (i !== at.index) {
            at.fail("coordinate order");
        }
        at.cells(marks).add(i, 4);
    });
    const values = await marks.read();
    for (const x of values) {
        if (x !== 7) {
            throw new Error("Coverage");
        }
    }
}
