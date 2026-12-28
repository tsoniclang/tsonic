#![forbid(unsafe_code)]

use std::any::Any;
use tsonic_runtime::{BF16, F16};

#[repr(transparent)]
#[derive(Clone, Copy)]
pub struct Packed<T, const N: usize>([T; N]);

#[derive(Clone, Copy)]
pub enum Operation { Add, Sub, Mul }

pub trait Lane: Copy + PartialEq + PartialOrd {
    fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N];
}

macro_rules! integer {
    ($($ty:ty),*) => {$(
        impl Lane for $ty {
            #[inline]
            fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N] {
                std::array::from_fn(|i| match op {
                    Operation::Add => a[i].wrapping_add(b[i]),
                    Operation::Sub => a[i].wrapping_sub(b[i]),
                    Operation::Mul => a[i].wrapping_mul(b[i]),
                })
            }
        }
    )*}
}
integer!(i8, i16, i32, i64, u8, u16, u32, u64);

macro_rules! scalar {
    ($a:expr, $b:expr, $op:expr) => {
        match $op {
            Operation::Add => $a + $b,
            Operation::Sub => $a - $b,
            Operation::Mul => $a * $b,
        }
    }
}

macro_rules! half {
    ($ty:ty) => {
        impl Lane for $ty {
            #[inline]
            fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N] {
                std::array::from_fn(|i| scalar!(a[i], b[i], op))
            }
        }
    }
}
half!(F16);
half!(BF16);

macro_rules! float {
    ($ty:ty, $width:literal) => {
        impl Lane for $ty {
            #[inline]
            fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N] {
                let mut result = [0.0; N];
                let mut blocks = result.chunks_exact_mut($width);
                let inputs = a.chunks_exact($width).zip(b.chunks_exact($width));
                for (out, (x, y)) in blocks.by_ref().zip(inputs) {
                    for i in 0..$width {
                        out[i] = scalar!(x[i], y[i], op);
                    }
                }
                let tail = blocks.into_remainder();
                let start = N - tail.len();
                for (i, out) in tail.iter_mut().enumerate() {
                    *out = scalar!(a[start + i], b[start + i], op);
                }
                result
            }
        }
    }
}

float!(f32, 4);
float!(f64, 2);

impl<T: Lane, const N: usize> Packed<T, N> {
    pub fn new(values: [T; N], _kind: u8) -> Self { Self(values) }
    pub fn lane(&self, index: u32) -> T {
        self.0[index as usize]
    }

    pub fn lanes(&self) -> [T; N] { self.0 }
    pub fn plus(&self, other: &Self) -> [T; N] { T::binary(&self.0, &other.0, Operation::Add) }
    pub fn minus(&self, other: &Self) -> [T; N] { T::binary(&self.0, &other.0, Operation::Sub) }
    pub fn times(&self, other: &Self) -> [T; N] { T::binary(&self.0, &other.0, Operation::Mul) }

    #[allow(non_snake_case)]
    pub fn multiplyAdd(&self, multiplier: &Self, addend: &Self) -> [T; N] {
        T::binary(&self.times(multiplier), &addend.0, Operation::Add)
    }

    pub fn less(&self, other: &Self) -> [u8; N] {
        std::array::from_fn(|i| u8::from(self.0[i] < other.0[i]))
    }

    pub fn equal(&self, other: &Self) -> [u8; N] {
        std::array::from_fn(|i| u8::from(self.0[i] == other.0[i]))
    }

    pub fn choose(&self, bits: &[u8; N], other: &Self) -> [T; N] {
        std::array::from_fn(|i| if bits[i] != 0 { self.0[i] } else { other.0[i] })
    }

    pub fn store(&self, values: &mut [T], start: u32) {
        values[start as usize..][..N].copy_from_slice(&self.0);
    }
}

pub fn loaded<T: Lane, const N: usize>(
    values: &[T], start: u32, _count: u32, _kind: u8,
) -> [T; N] {
    values[start as usize..][..N].try_into().expect("complete lanes")
}

fn gather<T: Lane, const N: usize>(values: &[T], positions: &[u32; N]) -> [T; N] {
    positions.map(|index| values[index as usize])
}

pub fn gathered<T: Lane, const N: usize>(
    values: &[T], positions: &[u32; N], _kind: u8,
) -> [T; N] {
    gather(values, positions)
}

pub fn reordered<T: Lane, const N: usize>(
    values: &[T; N], positions: &[u32; N],
) -> [T; N] {
    gather(values, positions)
}

// The shared conversion has already produced exactly the destination type.
// Keep this identity safe even if a package supplies inconsistent type arguments.
#[allow(non_snake_case)]
pub fn typedLane<T: Lane + 'static, U: Lane + 'static>(value: T, _destination: U) -> U {
    *(&value as &dyn Any).downcast_ref::<U>().expect("converted lane type")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tail_and_slice() {
        let source = [0., 1., 2., 3., 4., 5., 6.];
        let a = Packed::<f32, 5>::new(loaded(&source[1..], 1, 5, 10), 10);
        let b = Packed::new([2.; 5], 10);
        let c = Packed::new(a.multiplyAdd(&b, &a), 10);
        let mut dest = [1.; 6];
        c.store(&mut dest, 1);
        assert_eq!(dest, [1., 6., 9., 12., 15., 18.]);
        Packed::<f32, 0>::new([], 10).store(&mut dest, 6);
    }

    #[test]
    fn indexed_lanes() {
        let source = [0i32, 10, 20, 30, 40];
        let lanes = gathered(&source[1..], &[3, 0, 3], 2);
        assert_eq!(lanes, [40, 10, 40]);
        assert_eq!(reordered(&lanes, &[1, 2, 1]), [10, 40, 10]);
        assert_eq!(Packed::new(lanes, 2).lane(1), 10);
        assert_eq!(gathered::<i32, 0>(&[], &[], 2), []);
        assert_eq!(reordered::<i32, 0>(&[], &[]), []);
    }

    #[test]
    fn masks_and_wrapping() {
        let a = Packed::new([255u8, 2], 4);
        let b = Packed::new([1u8, 3], 4);
        assert_eq!(a.plus(&b), [0, 5]);
        assert_eq!(a.choose(&[128, 0], &b), [255, 3]);
        let x = Packed::new([f64::NAN, -0.0, 2.0], 11);
        let y = Packed::new([0.0, 0.0, 3.0], 11);
        assert_eq!(x.equal(&y), [0, 1, 0]);
        assert_eq!(x.less(&y), [0, 0, 1]);
        assert_eq!(typedLane(2u64, 0u64), 2);
    }
}
