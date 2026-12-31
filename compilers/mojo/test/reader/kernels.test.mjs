// Run with GPU_MOJO under the shared device lock. The provider supplies the MAX environment.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const provider = process.env.TSONIC_GPU ?? fileURLToPath(new URL("../../../../libs/packages/gpu/", import.meta.url));

function kernel(name, title, source, inspect, options = []) {
    test(title, { skip: !process.env.GPU_MOJO }, async () => {
        const { folder, run, runBuilt } = await import("../support/command.mjs");
        const { install } = await import(pathToFileURL(join(provider, "test/support/install.mjs")));
        const project = join(folder, name);
        await mkdir(join(project, "src"), { recursive: true });
        await writeFile(join(project, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["mojo"] }));
        const { name: packageName, version } = JSON.parse(await readFile(join(provider, "package.json"), "utf8"));
        await writeFile(
            join(project, "package.json"),
            JSON.stringify({ private: true, dependencies: { [packageName]: version } }),
        );
        await writeFile(join(project, "pixi.toml"), '[workspace]\nname = "test"\n\n[dependencies]\n');
        await writeFile(join(project, "src/main.ts"), source);
        await install(project, ["mojo"]);
        const made = run(project, "build", ...options);
        assert.equal(made.code, 0, made.errors);
        const root = join(project, "out/mojo/tsonic_program");
        const module = (packageName + "@" + version + ":node_modules/" + packageName).replaceAll(".", "_");
        inspect(
            await readFile(join(root, module, "core.mojo"), "utf8"),
            await readFile(join(root, "project/main.mojo"), "utf8"),
        );
        const result = runBuilt(project, made.out);
        assert.equal(result.code, 0, result.errors);
    });
}

kernel(
    "nested",
    "a helper calls a nested closure with a captured scalar",
    `import { Gpu } from "gpu:core";

function apply(f: (value: float32) => float32, value: float32): float32 {
    return f(value);
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("This computer has no usable GPU");
    const values = gpu.buffer<float32>([1, 2, 3, 4]);
    const factor: float32 = 3;
    const multiply = (v: float32): float32 => v * factor;
    gpu.each(values.len(), at => {
        const cells = at.cells(values);
        const forward = (v: float32): float32 => multiply(v);
        cells.store(at.index, apply(forward, cells.load(at.index)));
    });
    const result = await values.read();
    if (result.len() !== 4 || result[0] !== 3 || result[1] !== 6 ||
        result[2] !== 9 || result[3] !== 12) throw new Error("GPU scale");
}
`,
    core => {
        assert.match(core, /struct DeviceEnvironment/);
        assert.match(core, /capture_0: Float32/);
    },
);

kernel(
    "device-suppliers",
    "a device helper receives a captured function and one made at the current index",
    `import { Gpu } from "gpu:core";

function apply(f: (value: uint32) => uint32, value: uint32): uint32 {
    return f(value);
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("This computer has no usable GPU");
    const values = gpu.buffer<uint32>([1, 2, 3, 4]);
    const offset: uint32 = 10;
    const shift = (v: uint32): uint32 => v + offset;
    gpu.each(values.len(), at => {
        const cells = at.cells(values);
        const n: uint32 = at.index + 1;
        const scale = (v: uint32): uint32 => v * n;
        const shifted = apply(shift, cells.load(at.index));
        cells.store(at.index, apply(scale, shifted));
    });
    const result = await values.read();
    if (result.len() !== 4 || result[0] !== 11 || result[1] !== 24 ||
        result[2] !== 39 || result[3] !== 56) throw new Error("Device function layout");
}
`,
    core => {
        assert.match(core, /struct DeviceEnvironment/);
        assert.match(core, /capture_0: UInt32/);
    },
);

kernel(
    "join",
    "a wave combines values through static shared memory",
    `import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("This computer has no usable GPU");
    const values = gpu.buffer<float32>([1, 2, 3, 4]);
    const factor: float32 = 3;
    gpu.each(values.len(), at => {
        const cells = at.cells(values);
        const local = at.shared<float32, 4>();
        local.store(at.index, cells.load(at.index) * factor);
        cells.store(at.index, at.wave.join(local.load(at.index), (a, b) => a + b));
    });
    const result = await values.read();
    if (result.len() !== 4 || result[0] !== 30 || result[1] !== 30 ||
        result[2] !== 30 || result[3] !== 30) throw new Error("GPU scale");
}
`,
    core => {
        assert.match(core, /comptime T = Float32/);
        assert.match(core, /\.shared\[Float32, 4, \d+\]/);
    },
);

kernel(
    "checked-tile",
    "a checked side length determines the static shared area in a generic kernel",
    `import { Gpu, Buffer } from "gpu:core";
import { comptime, where } from "lang:comptime";

function tileFits(side: uint32): boolean {
    return side > 0 && side <= 16 && (side & (side - 1)) === 0;
}
function area<Side extends comptime<uint32>>(): uint32 { return Side * Side; }

function blur<Side extends comptime<uint32> & where<tileFits, Side>>(gpu: Gpu, values: Buffer<float32>): void {
    gpu.each(values.len(), at => {
        const cells = at.cells(values);
        const tile = at.shared<float32, area<Side>>();
        tile.store(at.index, cells.load(at.index));
        const sum = at.wave.join(tile.load(at.index), (a, b) => a + b);
        cells.store(at.index, sum / float32(area<Side>()));
    });
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const values = gpu.buffer<float32>([1, 2, 3, 4]);
    blur<2>(gpu, values);
    const result = await values.read();
    for (const pixel of result) {
        if (pixel !== 2.5) throw new Error("Tile average");
    }
}
`,
    (core, main) => {
        assert.match(core, /\.shared\[Float32, 4, \d+\]/);
        assert.doesNotMatch(main, /\btileFits\b/);
    },
);

kernel(
    "bound",
    "both checked faults retain their source and the queue recovers",
    `import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const input = gpu.buffer<uint32>([7, 9]);
    const output = gpu.empty<uint32>(2);
    let count: int32 = 0;
    gpu.each(2, at => at.set(output, at.read(input)[at.index + 1]));
    try {
        await gpu.done();
    } catch (error) {
        if (error.message.contains("index") && error.message.contains("main.ts:9:")) count += 1;
    }
    gpu.each(2, at => at.set(output, uint32(7) / at.index));
    try {
        await output.read();
    } catch (error) {
        if (error.message.contains("division") && error.message.contains("main.ts:15:")) count += 1;
    }
    if (count !== 2) throw new Error("Missing device check");
    gpu.each(2, at => at.set(output, at.read(input)[at.index] / uint32(2)));
    const result = await output.read();
    if (result[0] !== 3 || result[1] !== 4) throw new Error("Recovery");
}
`,
    core => {
        assert.match(core, /empty_\d+\[UInt32\]/);
        assert.match(core, /\[Int\(\w+\)\] if \w+ else UInt32\(0\)/);
        assert.doesNotMatch(core, /MaybeUninit\[UInt32\]/);
        assert.match(core, /plan\.place\(\d+, "src\/main\.ts:9:/);
        assert.match(core, /plan\.place\(\d+, "src\/main\.ts:15:/);
    },
);

kernel(
    "variants",
    "two host frames and only three paths for the nested feature test",
    `import { Gpu, type At } from "gpu:core";

function add(v: uint32): uint32 {
    return v + 1;
}

async function apply(gpu: Gpu, fn: (at: At) => void): Task<void> {
    gpu.each(4, fn);
    await gpu.done();
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const output = gpu.empty<uint32>(4);
    const initial: uint32 = 2;
    await apply(gpu, at => {
        if (at.has("float64")) at.set(output, add(at.index) + initial);
        else if (at.has("waves")) at.set(output, initial);
        else at.set(output, initial + 1);
    });
    await apply(gpu, at => {
        const cells = at.cells(output);
        cells.store(at.index, cells.load(at.index) * 3);
    });
    const result = await output.read();
    const expected: uint32 = gpu.has("float64") ? 18 : (gpu.has("waves") ? 6 : 9);
    if (result[3] !== expected || add(4) !== 5) throw new Error("Static variants");
}
`,
    (core, main) => {
        assert.equal(main.match(/def apply_step\w*\(/g)?.length, 2);
        assert.equal(core.match(/plan\.has\(/g)?.length, 2);
        assert.equal(core.match(/plan\.enqueue\(/g)?.length, 4);
    },
);

kernel(
    "aggregate",
    "only active buffer leaves of records, arrays and unions enter the launch",
    `import { Gpu, type Buffer } from "gpu:core";

function first(pair: {first: Buffer<uint32>; second: Buffer<uint32>}): Buffer<uint32> {
    return pair.first;
}

function fromBank(group: {items: Buffer<uint32>[2]}, i: uint32): Buffer<uint32> {
    return group.items[i];
}

function optional(b: Buffer<uint32>, yes: boolean): Buffer<uint32> | null {
    return yes ? b : null;
}

function variant(b: Buffer<uint32>, yes: boolean): Buffer<uint32> | uint32 {
    return yes ? b : uint32(1);
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const a = gpu.buffer<uint32>([1, 2]);
    const b = gpu.buffer<uint32>([3, 4]);
    const out = gpu.empty<uint32>(2);
    const pair = { first: a, second: out };
    const bank: Buffer<uint32>[2] = [a, b];
    const group: {items: Buffer<uint32>[2]} = { items: [a, b] };
    const choose = (i: uint32): Buffer<uint32> => bank[i];
    const maybe = optional(a, true);
    const other = variant(b, true);
    gpu.each(2, at => {
        at.set(out, at.read(first(pair))[at.index] + at.read(bank[at.index])[at.index]);
    });
    gpu.each(2, at => {
        const cells = at.cells(out);
        if (maybe !== null) cells.store(at.index, cells.load(at.index) + at.read(maybe)[at.index]);
    });
    gpu.each(2, at => {
        const cells = at.cells(out);
        if (is<Buffer<uint32>>(other)) cells.store(at.index, cells.load(at.index) + at.read(other)[at.index]);
    });
    gpu.each(2, at => {
        const cells = at.cells(out);
        const x = at.read(fromBank(group, at.index))[at.index];
        const y = at.read(choose(at.index))[at.index];
        cells.store(at.index, cells.load(at.index) + x + y);
    });
    const result = await out.read();
    if (result[0] !== 8 || result[1] !== 20) throw new Error("Encoded captures");
}
`,
    core => {
        assert.match(core, /\.first\.native, 1\)/);
        assert.match(core, /\.second\.native, 0\)/);
        assert.match(core, /DeviceCapture\[Array\[DeviceValue, 2\]\]/);
        assert.match(core, /struct DeviceUnion/);
        assert.match(core, /DeviceCapture\[DeviceValue_\d+\]/);
        assert.match(core, /DeviceCapture\[DeviceEnvironment\]/);
    },
);

kernel(
    "optional-record",
    "a borrowed optional record is copied before entering the launch",
    `import { Gpu } from "gpu:core";

function offset(enabled: boolean): { delta: uint32 } | null {
    return enabled ? { delta: uint32(7) } : null;
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const opt = offset(true);
    const out = gpu.empty<uint32>(2);
    gpu.each(2, at => {
        if (opt !== null) at.set(out, opt.delta + at.index);
    });
    const result = await out.read();
    if (result[0] !== 7 || result[1] !== 8) throw new Error("optional record");
}
`,
    core => {
        assert.match(core, /copymaybe\(placeas\[main_captures/);
    },
);

kernel(
    "choice",
    "a thread selects the value of a buffer capture and of a helper argument",
    `import { Gpu, type At, type Buffer } from "gpu:core";

const feature = "tiles";
const element: uint32 = 0;

function choose(at: At, left: Buffer<uint32>, right: Buffer<uint32>): uint32 {
    return at.read(at.index === 0 ? left : right)[at.index];
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const a = gpu.buffer<uint32>([1, 2]);
    const b = gpu.buffer<uint32>([5, 7]);
    const out = gpu.empty<uint32>(2);
    gpu.each(2, at => at.set(out, at.read(at.index === 0 ? a : b)[at.index]));
    const direct = await out.read();
    if (direct[0] !== 1 || direct[1] !== 7) throw new Error("Direct selection");
    gpu.each(2, at => {
        if (at.has(feature)) at.set(out, choose(at, b, a) + element);
        else at.set(out, choose(at, b, a));
    });
    const indirect = await out.read();
    if (indirect[0] !== 5 || indirect[1] !== 2) throw new Error("Helper selection");
}
`,
    core => {
        assert.doesNotMatch(core, /lend\(\w+\) if [^\n]+ else lend\(/);
        assert.match(core, /left: DeviceValue, right: DeviceValue/);
    },
);

kernel(
    "numeric",
    "device constructors have a result and inferred native arguments have their checked widths",
    `import { Gpu, Int4x2 } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const out = gpu.empty<uint32>(4);
    gpu.each(4, at => {
        const bits = new Int4x2(uint8(at.index));
        const count = at.sum<uint32>(1);
        const low = at.min<float32>(1.25);
        const high = at.max<float32>(2.5);
        const prefix = at.scan<uint32>(1);
        const first = at.from<float32>(1.5, 0);
        if (low !== 1.25 || high !== 2.5 || first !== 1.5 || prefix > 4) at.fail("Collective");
        at.set(out, count + uint32(bits.bits));
    });
    const values = await out.read();
    if (values[0] !== 4 || values[3] !== 7) throw new Error("Constructor or sum");
}
`,
    core => {
        assert.match(core, /def device_\d+\([^\n]+\) -> Int4x2:/);
        assert.match(core, /\.sum\(UInt32\(1\)\)/);
        assert.match(core, /\.scan\(UInt32\(1\)\)/);
        assert.match(core, /\.min\(Float32\(/);
        assert.match(core, /\.max\(Float32\(/);
        assert.match(core, /from.\(Float32\(/);
    },
);

kernel(
    "acknowledged",
    "test mode retains the acknowledged device fault and recovers",
    `import { unsafe } from "lang:unsafe";
import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) throw new Error("No device");
    const input = gpu.buffer<uint32>([11, 12]);
    const output = gpu.empty<uint32>(2);
    gpu.each(2, at => at.set(output, unsafe(() => at.read(input)[at.index + 1])));
    try {
        await gpu.done();
    } catch (error) {
        if (!error.message.contains("main.ts:8:") || !error.message.contains("index")) throw move(error);
        gpu.each(2, at => at.set(output, unsafe(() => at.read(input)[at.index])));
        const result = await output.read();
        if (result[0] === 11 && result[1] === 12) return;
    }
    throw new Error("Expected device fault and recovery");
}
`,
    core => {
        assert.match(core, /plan\.place\(\d+, "src\/main\.ts:8:/);
        assert.match(core, /\[Int\(\w+\)\] if \w+ else UInt32\(0\)/);
    },
    ["--test"],
);
