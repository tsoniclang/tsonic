class Self<F extends typefn<1>> {
  data: F<Self<F>> | null;
  value: int32;
  constructor(value: int32) {
    this.data = null;
    this.value = value;
  }
  read(): int32 {
    return this.value;
  }
}

type No<T> = int32;
export function run(x: int32): int32 {
  let s: Self<No> = new Self<No>(x);
  return s.read();
}