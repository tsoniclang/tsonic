// The shortest text of a number, worked out with whole numbers. Nothing here rounds. A number is `top / under`, and a text fits if it is
// inside the limits to the next numbers. The limits belong to it if the last bit of the number is 0.

const view = new DataView(new ArrayBuffer(8));
const forms = {
    single: { width: 32, fraction: 23, low: -149 },
    double: { width: 64, fraction: 52, low: -1074 },
};

// The number with these bits, without its sign.
export function numberOf(form, bits) {
    if (form === "single") {
        view.setUint32(0, Number(bits));
        return view.getFloat32(0);
    }
    view.setBigUint64(0, bits);
    return view.getFloat64(0);
}

export function bitsOf(form, value) {
    if (form === "single") {
        view.setFloat32(0, value);
        return BigInt(view.getUint32(0));
    }
    view.setFloat64(0, value);
    return view.getBigUint64(0);
}

// The digits and the power of ten of the last one. `size` is finite and above zero.
function digitsOf(form, size) {
    const { fraction, low } = forms[form],
        bits = bitsOf(form, size),
        full = 1n << BigInt(fraction);
    const part = bits % full,
        exponent = Number(bits / full),
        whole = exponent === 0 ? part : part + full;
    const power = low + Math.max(exponent - 1, 0);
    // In quarters of the last bit, so that the limits are whole numbers too.
    const up = power > 2 ? 1n << BigInt(power - 2) : 1n,
        under = power < 2 ? 1n << BigInt(2 - power) : 1n;
    const top = whole * 4n * up,
        above = 2n * up,
        below = part === 0n && exponent > 1 ? up : above,
        closed = whole % 2n === 0n;
    for (let last = Math.floor(Math.log10(size)) + 1; ; last -= 1) {
        // The number is `scaled / unit` in units of the last digit.
        const grow = last < 0 ? 10n ** BigInt(-last) : 1n,
            unit = under * (last > 0 ? 10n ** BigInt(last) : 1n),
            scaled = top * grow;
        const down = scaled / unit,
            fits = digits => {
                const away = digits * unit - scaled,
                    limit = (away < 0n ? below : above) * grow,
                    far = away < 0n ? -away : away;
                return digits > 0n && (closed ? far <= limit : far < limit);
            };
        const twice = 2n * (scaled - down * unit),
            up1 = down + 1n;
        const first = twice > unit || (twice === unit && down % 2n === 1n) ? up1 : down,
            second = first === down ? up1 : down;
        if (fits(first)) {
            return { digits: String(first), last };
        }
        if (fits(second)) {
            return { digits: String(second), last };
        }
    }
}

// The notation of JavaScript.
export function shortestText(form, value) {
    if (value === 0) {
        return Object.is(value, -0) ? "-0" : "0";
    }
    const { digits, last } = digitsOf(form, Math.abs(value)),
        text = digits.replace(/0+$/, ""),
        sign = value < 0 ? "-" : "";
    const point = digits.length + last,
        count = text.length;
    if (point > 21 || point < -5) {
        return `${sign}${text[0]}${count > 1 ? "." + text.slice(1) : ""}e${point > 0 ? "+" : "-"}${Math.abs(point - 1)}`;
    }
    if (point <= 0) {
        return `${sign}0.${"0".repeat(-point)}${text}`;
    }
    return sign + (count <= point ? text.padEnd(point, "0") : `${text.slice(0, point)}.${text.slice(point)}`);
}

// Numbers that are exactly in the middle between two texts with equally many digits, and both texts mean this number. Behind the point such
// a number has `places + 1` binary digits, and the distance to the next number is between these two powers.
export function* halves(form, count) {
    const { fraction } = forms[form];
    for (let places = 1; places < 24; places += 1) {
        for (let step = places + 1; 2 ** -step >= 10 ** -places; step += 1) {
            const least = 2 ** (fraction - step),
                odd = 2 ** -(places + 1);
            for (let i = 0; i < count; i += 1) {
                const value = (Math.floor(least / odd / 2) + Math.floor(least / odd / 2 / count) * i) * 2 * odd + odd;
                if (value >= least && value < 2 * least && numberOf(form, bitsOf(form, value)) === value) {
                    yield value;
                }
            }
        }
    }
}
