interface I<T> {} class Holder<T extends I<T> & I<T>> {} class Empty {} function bad(h: Holder<Empty>): void {}
