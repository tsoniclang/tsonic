export const now = () => performance.now() * 1e6;
export function report(name, value) { console.log(name, value); }

function range(data, start) {
    if (start > data.count || data.count - start < 8) throw new Error("The vector exceeds the slice");
}

export function handDot(a, b, checked) {
    if (a.count % 8 || a.count !== b.count) throw new Error("dot inputs");
    let total = 0;
    for (let i = 0; i < a.count; i += 8) {
        if (checked) {
            range(a, i);
            range(b, i);
        }
        let block = 0;
        for (let j = 0; j < 8; j++) {
            block = Math.fround(block + Math.fround(a.data[a.start + i + j] * b.data[b.start + i + j]));
        }
        total = Math.fround(total + block);
    }
    return total;
}

export function handAdd(a, b, z, checked) {
    if (a.count % 8 || a.count !== b.count || a.count !== z.count) throw new Error("multiply-add inputs");
    for (let i = 0; i < a.count; i += 8) {
        if (checked) {
            range(a, i);
            range(b, i);
            range(z, i);
        }
        for (let j = 0; j < 8; j++) {
            const at = z.start + i + j;
            const product = Math.fround(a.data[a.start + i + j] * b.data[b.start + i + j]);
            z.data[at] = Math.fround(product + z.data[at]);
        }
    }
}

const order = [2, 0, 1, 5, 7, 4, 6, 3];

export function handLanes(a, output, operation) {
    if (a.count % 8 || a.count !== output.count) throw new Error("lane inputs");
    for (let i = 0; i < a.count; i += 8) {
        range(output, i);
        range(a, i);
        const values = a.data, start = a.start + i;
        const target = output.data, write = output.start + i;
        range(output, i);
        for (let j = 0; j < 8; j++) {
            const value = target[write + j];
            const input = operation === 2 && j % 2 ? -1 : values[start + (operation === 0 ? order[j] : j)];
            const sum = input + value;
            const limited = operation === 1 ? Math.min(32767, Math.max(-32768, sum)) : sum;
            target[write + j] = limited << 16 >> 16;
        }
    }
}
