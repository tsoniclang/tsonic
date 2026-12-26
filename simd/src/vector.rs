#![allow(non_snake_case)]

use std::any::Any;
use tsonic_runtime::{BF16, F16};

#[repr(transparent)]
#[derive(Clone, Copy)]
pub struct Packed<T, const N: usize>([T; N]);

#[derive(Clone, Copy)]
pub enum Operation {
    Add,
    Sub,
    Mul,
}

pub trait Lane: Copy + Default + PartialEq + PartialOrd {
    fn accumulate(self, rhs: Self) -> Self;
    fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N];
}

macro_rules! integer {
    ($($ty:ty),*) => {$(
        impl Lane for $ty {
            fn accumulate(self,rhs: Self)->Self{self.wrapping_add(rhs)}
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
    };
}

macro_rules! half {
    ($ty:ty) => {
        impl Lane for $ty {
            fn accumulate(self, rhs: Self) -> Self {
                self + rhs
            }
            #[inline]
            fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N] {
                std::array::from_fn(|i| scalar!(a[i], b[i], op))
            }
        }
    };
}
half!(F16);
half!(BF16);

macro_rules! float {
    ($ty:ty, $width:literal, $load:ident, $store:ident, $add:ident, $sub:ident, $mul:ident) => {
        impl Lane for $ty {
            fn accumulate(self, rhs: Self) -> Self {
                self + rhs
            }
            #[inline]
            fn binary<const N: usize>(a: &[Self; N], b: &[Self; N], op: Operation) -> [Self; N] {
                let mut result = [0.0; N];
                let mut i = 0;
                while N - i >= $width {
                    // This host guarantees the instruction set. Both loads
                    // and the store fit even at scalar-only alignment.
                    unsafe {
                        let x = $load(a.as_ptr().add(i));
                        let y = $load(b.as_ptr().add(i));
                        let z = match op {
                            Operation::Add => $add(x, y),
                            Operation::Sub => $sub(x, y),
                            Operation::Mul => $mul(x, y),
                        };
                        $store(result.as_mut_ptr().add(i), z);
                    }
                    i += $width;
                }
                while i < N {
                    result[i] = scalar!(a[i], b[i], op);
                    i += 1;
                }
                result
            }
        }
    };
}

#[cfg(target_arch = "x86_64")]
mod sse2 {
    use super::*;
    use std::arch::x86_64::*;
    float!(
        f32,
        4,
        _mm_loadu_ps,
        _mm_storeu_ps,
        _mm_add_ps,
        _mm_sub_ps,
        _mm_mul_ps
    );
    float!(
        f64,
        2,
        _mm_loadu_pd,
        _mm_storeu_pd,
        _mm_add_pd,
        _mm_sub_pd,
        _mm_mul_pd
    );
}

#[cfg(all(target_arch = "aarch64", target_feature = "neon"))]
mod neon {
    use super::*;
    use std::arch::aarch64::*;
    float!(
        f32, 4, vld1q_f32, vst1q_f32, vaddq_f32, vsubq_f32, vmulq_f32
    );
    float!(
        f64, 2, vld1q_f64, vst1q_f64, vaddq_f64, vsubq_f64, vmulq_f64
    );
}

#[cfg(not(any(
    target_arch = "x86_64",
    all(target_arch = "aarch64", target_feature = "neon")
)))]
mod portable {
    use super::*;
    half!(f32);
    half!(f64);
}

impl<T: Lane, const N: usize> Packed<T, N> {
    pub fn new(values: &[T; N], _kind: u8) -> Self {
        Self(*values)
    }
    /// # Safety
    /// The shared get operation has established index < N.
    pub unsafe fn lane(&self, index: u32) -> T {
        unsafe { *self.0.get_unchecked(index as usize) }
    }

    pub fn lanes(&self) -> [T; N] {
        self.0
    }
    pub fn ordered(&self) -> T {
        self.0.iter().copied().fold(T::default(), T::accumulate)
    }
    pub fn plus(&self, other: &Self) -> [T; N] {
        T::binary(&self.0, &other.0, Operation::Add)
    }
    pub fn minus(&self, other: &Self) -> [T; N] {
        T::binary(&self.0, &other.0, Operation::Sub)
    }
    pub fn times(&self, other: &Self) -> [T; N] {
        T::binary(&self.0, &other.0, Operation::Mul)
    }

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

    /// # Safety
    /// start..start+N is writable and in bounds, including for an empty store.
    pub unsafe fn store(&self, values: &mut [T], start: u32) {
        if N == 0 {
            return;
        }
        unsafe {
            values
                .as_mut_ptr()
                .add(start as usize)
                .cast::<[T; N]>()
                .write(self.0)
        }
    }
}

/// # Safety
/// The caller supplies N readable lanes starting at start within this slice.
pub unsafe fn loaded<T: Lane, const N: usize>(
    values: &[T],
    start: u32,
    count: u32,
    _kind: u8,
) -> [T; N] {
    assert_eq!(count as usize, N, "fixed load extent differs from binding");
    if N == 0 {
        return [T::default(); N];
    }
    unsafe { values.as_ptr().add(start as usize).cast::<[T; N]>().read() }
}

unsafe fn gather<T: Lane, const N: usize>(values: &[T], positions: &[u32; N]) -> [T; N] {
    positions.map(|index| unsafe { *values.get_unchecked(index as usize) })
}

/// # Safety
/// Every position must identify a readable element in values.
pub unsafe fn gathered<T: Lane, const N: usize>(
    values: &[T],
    positions: &[u32; N],
    _kind: u8,
) -> [T; N] {
    unsafe { gather(values, positions) }
}

/// # Safety
/// Every position must be less than N. Positions may repeat.
pub unsafe fn reordered<T: Lane, const N: usize>(values: &[T; N], positions: &[u32; N]) -> [T; N] {
    unsafe { gather(values, positions) }
}

// The shared conversion has already produced exactly the destination type.
// Keep this identity safe even if a package supplies inconsistent type arguments.
pub fn typedLane<T: Lane + 'static, U: Lane + 'static>(value: T, _destination: U) -> U {
    *(&value as &dyn Any)
        .downcast_ref::<U>()
        .expect("converted lane type")
}

pub fn within<const N: usize>(positions: &[u32; N], count: u32) -> bool {
    positions.iter().all(|&i| i < count)
}

pub fn masked<T: Lane, const N: usize>(
    source: &[T],
    start: u32,
    bits: &[u8; N],
    fallback: &[T; N],
) -> [T; N] {
    std::array::from_fn(|i| {
        if bits[i] == 0 {
            fallback[i]
        } else {
            source[start as usize + i]
        }
    })
}
