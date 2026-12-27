type Choice=float64 | int32;
function identity<Value extends ImplicitlyCopyable>(value:Value):Value {return value;}
function real(value:Choice):boolean {return is<float64>(value);}
const whole=real(identity<Choice>(3));
const fractional=real(identity<Choice>(3.0));
const selected=real(identity<Choice>(float64(3)));export function main(): void {}
export function readWhole():boolean{return whole;}
export function readFractional():boolean{return fractional;}