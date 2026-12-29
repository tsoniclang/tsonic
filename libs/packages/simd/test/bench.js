export const now = () => performance.now() * 1e6;
export function report(name, value) {
    console.log(name, value);
}

function range(data, start) {
    if (start > data.length || data.length - start < 8) {
        throw new Error("The vector exceeds the slice");
    }
}

function handDot(a, b, checked) {
    if (a.length % 8 || a.length !== b.length) {
        throw new Error("dot inputs");
    }
    let total = 0;
    for (let i = 0; i < a.length; i += 8) {
        if (checked) {
            range(a, i);
            range(b, i);
        }
        let block = 0;
        for (let j = 0; j < 8; j++) {
            block = Math.fround(block + Math.fround(a[i + j] * b[i + j]));
        }
        total = Math.fround(total + block);
    }
    return total;
}

function handAdd(a, b, z, checked) {
    if (a.length % 8 || a.length !== b.length || a.length !== z.length) {
        throw new Error("multiply-add inputs");
    }
    for (let i = 0; i < a.length; i += 8) {
        if (checked) {
            range(a, i);
            range(b, i);
            range(z, i);
        }
        for (let j = 0; j < 8; j++) {
            const at = i + j;
            const product = Math.fround(a[i + j] * b[i + j]);
            z[at] = Math.fround(product + z[at]);
        }
    }
}

const order = [2, 0, 1, 5, 7, 4, 6, 3];

function handLanes(a, output, operation) {
    if (a.length % 8 || a.length !== output.length) {
        throw new Error("lane inputs");
    }
    for (let i = 0; i < a.length; i += 8) {
        range(output, i);
        range(a, i);
        for (let j = 0; j < 8; j++) {
            const value = output[i + j];
            const input = operation === 2 && j % 2 ? -1 : a[i + (operation === 0 ? order[j] : j)];
            const sum = input + value;
            const limited = operation === 1 ? Math.min(32767, Math.max(-32768, sum)) : sum;
            output[i + j] = (limited << 16) >> 16;
        }
    }
}

export function products(a, b, checked) {
    const kind = checked ? "hand-checked-" : "hand-raw-";
    let total = 0;
    const start = now();
    for (let k = 0; k < 8; k++) {
        total = Math.fround(total + handDot(a, b, checked));
    }
    report(kind + "dot", now() - start);
    if (total !== 114688) {
        throw new Error("dot result");
    }

    const output = new Array(a.length).fill(0);
    const next = now();
    for (let k = 0; k < 8; k++) {
        handAdd(a, b, output, checked);
    }
    report(kind + "add", now() - next);
    return output;
}

export function integers(a, operation, name) {
    const output = new Array(a.length).fill(0);
    const start = now();
    for (let k = 0; k < 8; k++) {
        handLanes(a, output, operation);
    }
    report("hand-" + name, now() - start);
    return output;
}
