import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const b = gpu.empty<int32>(4);
    let stage = gpu.staging<int32>(4);
    if (stage.count() !== 4 || stage.load(2) !== 0) {
        throw new Error("Staging");
    }
    stage.store(0, 22);
    b.write(stage);
    stage.store(0, 80);
    if (stage.load(0) !== 80) {
        throw new Error("Staging mutation");
    }
    stage = await b.readInto(move(stage));
    if (stage.load(0) !== 22) {
        throw new Error("Queued staging changed");
    }
    stage.store(2, -7);
    b.write(stage);
    stage = await b.readInto(move(stage));
    if (stage.load(2) !== -7) {
        throw new Error("Staging reuse");
    }
    let errors: int32 = 0;
    try {
        stage.store(4, 0);
    } catch (error) {
        errors += 1;
    }
    try {
        stage.load(4);
    } catch (error) {
        errors += 1;
    }
    if (errors !== 2) {
        throw new Error("Staging bounds");
    }
}
