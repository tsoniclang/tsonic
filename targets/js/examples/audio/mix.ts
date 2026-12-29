
export class Stereo {
    left: float32;
    right: float32;

    constructor(left: float32, right: float32) {
        this.left = left;
        this.right = right;
    }

    static [operators.add](a: Stereo, b: Stereo): Stereo {
        return new Stereo(a.left + b.left, a.right + b.right);
    }

    static [operators.add](a: Shared<Stereo>, b: Stereo): Shared<Stereo> {
        return new Shared<Stereo>(a.value + b);
    }
}

function accumulate(output: mut<Stereo>, sample: Stereo): void {
    output += sample;
}

export function mix(output: mut<Stereo>, left: float32, right: float32): void {
    accumulate(output, new Stereo(left, right));
}

export function silence(): Shared<Stereo> {
    return new Shared<Stereo>(new Stereo(0, 0));
}

export function addTrack(output: mut<Shared<Stereo>>, track: Stereo): void {
    output += track;
}

export function snapshot(output: Shared<Stereo>): Shared<Stereo> {
    return copy(output);
}

export function samples(output: Shared<Stereo>): Stereo {
    return new Stereo(output.value.left, output.value.right);
}

export function close(output: owned<Shared<Stereo>>): void {}
