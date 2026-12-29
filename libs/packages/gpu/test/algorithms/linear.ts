import { Gpu } from "gpu:core";
import { map, zip, sum, min, max, reduce, scan } from "gpu:algorithms";

type Affine = { factor: uint32; offset: uint32 };

// Composition is associative but not commutative. The right map runs last.
function compose(a: Affine, b: Affine): Affine {
    return { factor: (a.factor * b.factor) % 65521, offset: (a.offset * b.factor + b.offset) % 65521 };
}

async function tiles(gpu: Gpu): Task<void> {
    const count: uint32 = 1027;
    const rows = gpu.empty<Affine>(count);
    gpu.each(count, at => at.set<Affine>(rows, { factor: 3, offset: at.index }));
    const identity: Affine = { factor: 1, offset: 0 };
    const value = await reduce<Affine>(gpu, rows, identity, compose);
    let expected: uint32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        expected = (3 * expected + i) % 65521;
    }
    if (value.offset !== expected) {
        throw new Error("Reordered record fold");
    }

    const floats = gpu.empty<float32>(count);
    gpu.each(count, at => at.set(floats, at.index % 2 === 0 ? float32(0.1) : float32(0.2)));
    const first = await sum(gpu, floats);
    const again = await sum(gpu, floats);
    if (first !== again || !(first > 153.99 && first < 154.01)) {
        throw new Error("Floating grouping");
    }
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    await tiles(gpu);
    const original = gpu.buffer<int32>([4, 1, 3, 2, 5]);
    const scaled = gpu.empty<int32>(5);
    const added = gpu.empty<int32>(5);
    map(gpu, original, scaled, x => x * 2);
    zip(gpu, original, scaled, added, (a, b) => a + b);
    if ((await reduce(gpu, original, 1, (a, b) => a * b)) !== 120) {
        throw new Error("Product");
    }
    if ((await sum(gpu, added)) !== 45) {
        throw new Error("Sum");
    }
    if ((await min(gpu, added)) !== 3 || (await max(gpu, added)) !== 15) {
        throw new Error("Range");
    }
    const totals = await scan(gpu, original).read();
    if (totals[0] !== 4 || totals[1] !== 5 || totals[2] !== 8 || totals[3] !== 10 || totals[4] !== 15) {
        throw new Error("Prefix sums");
    }
    const other = gpu.queue();
    const one = original.part(1, 1);
    other.after(gpu.mark());
    other.write<int32>(one, [11]);
    if ((await sum(other, one)) !== 11) {
        throw new Error("Single element queue");
    }
    const none = gpu.empty<int32>(0);
    if ((await sum(gpu, none)) !== 0 || (await reduce(gpu, none, 1, (a, b) => a * b)) !== 1) {
        throw new Error("Identity");
    }
    let errors: uint32 = 0;
    try {
        await min(gpu, none);
    } catch (error) {
        errors += 1;
    }
    try {
        await max(gpu, none);
    } catch (error) {
        errors += 1;
    }
    try {
        map(gpu, original, none, x => x);
    } catch (error) {
        errors += 1;
    }
    try {
        zip(gpu, original, none, scaled, (a, b) => a + b);
    } catch (error) {
        errors += 1;
    }
    if (errors !== 4) {
        throw new Error("Invalid lengths");
    }
}
