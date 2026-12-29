import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const devices = await Gpu.all();
    if (devices.len() === 0) {
        throw new Error("No device");
    }
    const source = devices[0].buffer<uint32>([1, 2, 3, 4]);
    for (const gpu of devices) {
        const other = gpu.empty<uint32>(4);
        source.copyTo(other);
        const values = await other.read();
        if (values[0] !== 1 || values[3] !== 4) {
            throw new Error("Device copy");
        }
    }
    if (devices.len() > 1) {
        const remote = devices[1];
        const local = remote.empty<uint32>(4);
        remote.each(4, at => {
            if (at.has("tiles")) {
                at.set(source, 0);
            } else {
                at.set(local, at.index);
            }
        });
        if ((await local.read())[3] !== 3) {
            throw new Error("Inactive foreign device");
        }
        try {
            devices[1].each(4, at => at.set(source, 0));
        } catch (error) {
            return;
        }
        throw new Error("Foreign buffer accepted");
    }
}
