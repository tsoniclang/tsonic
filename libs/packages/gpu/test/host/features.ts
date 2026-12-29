import { contains } from "common:text";
import { bfloat16 } from "lang:numbers";
import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    if (gpu.has("tiles") || gpu.has("absent")) {
        throw new Error("Unknown feature");
    }
    if (gpu.limits.sharedBytes === 0 || gpu.limits.memoryBytes === 0) {
        throw new Error("Invalid limits");
    }
    const output = gpu.empty<uint32>(1);
    gpu.each(1, at => {
        if (at.has("float64")) {
            const number: float64 = 13;
            at.set(output, uint32(number));
        } else {
            at.set(output, 9);
        }
    });
    const answer = await output.read();
    if (answer[0] !== (gpu.has("float64") ? uint32(13) : uint32(9))) {
        throw new Error("Feature branch");
    }
    if (!gpu.has("bfloat16")) {
        try {
            gpu.each(1, at => at.set(output, uint32(bfloat16(at.index))));
        } catch (error) {
            if (error.message.contains("bfloat16")) {
                return;
            }
            throw move(error);
        }
        throw new Error("Missing feature accepted");
    }
}
