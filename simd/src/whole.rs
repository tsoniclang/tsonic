use std::ops::BitAnd;

pub trait Integer: Copy + BitAnd<Output = Self> {
    fn shift(self, distance: u32) -> Self;
    fn limited(self, other: Self) -> Self;
}
macro_rules! integer {
    ($($ty:ty),*) => {$(
        impl Integer for $ty {
            fn shift(self, distance:u32)->Self {self.wrapping_shl(distance)}
            fn limited(self, other:Self)->Self {self.saturating_add(other)}
        }
    )*}
}
integer!(i8, i16, i32, i64, u8, u16, u32, u64);

pub fn intersection<T: Integer, const N: usize>(a: &[T; N], b: &[T; N]) -> [T; N] {
    std::array::from_fn(|i| a[i] & b[i])
}

pub fn leftShift<T: Integer, const N: usize>(a: &[T; N], distance: u32) -> [T; N] {
    a.map(|v| v.shift(distance))
}

pub fn limitedSum<T: Integer, const N: usize>(a: &[T; N], b: &[T; N], _kind: u8) -> [T; N] {
    std::array::from_fn(|i| a[i].limited(b[i]))
}
