class Cell<T> {}
type Amb<X> = Cell<X> extends Cell<infer T | infer U> ? T : X;
