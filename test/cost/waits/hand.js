function* numbers(count) {
    for (let i = 0; i < count; i++) if (i % 3 !== 0) yield i;
}

export function items(count) {
    let sum = 0n;
    for (const item of numbers(count)) sum = BigInt.asIntN(64, sum + BigInt(item));
    return sum;
}

async function first(value) { return value % 7; }
async function second(value) { return await first(value) + 1; }
async function third(value) { return await second(value) + 1; }
async function fourth(value) { return await third(value) + 1; }
async function fifth(value) { return await fourth(value) + 1; }

export async function nested(count) {
    let sum = 0;
    for (let i = 0; i < count; i++) sum = sum % 1000 + await fifth(i);
    return sum;
}
