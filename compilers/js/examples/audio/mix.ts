import { Arc } from "common:arc";
import { operators } from "lang:arithmetic";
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

    static [operators.add](a: Arc<Stereo>, b: Stereo): Arc<Stereo> {
        return new Arc<Stereo>(a.value + b);
    }
}

function accumulate(output: mut<Stereo>, sample: Stereo): void {
    output += sample;
}

export function mix(output: mut<Stereo>, left: float32, right: float32): void {
    accumulate(output, new Stereo(left, right));
}

export function silence(): Arc<Stereo> {
    return new Arc<Stereo>(new Stereo(0, 0));
}

export function addTrack(output: mut<Arc<Stereo>>, track: Stereo): void {
    output += track;
}

export function snapshot(output: Arc<Stereo>): Arc<Stereo> {
    return output.clone();
}

export function samples(output: Arc<Stereo>): Stereo {
    return new Stereo(output.value.left, output.value.right);
}

export function close(output: owned<Arc<Stereo>>): void {}
