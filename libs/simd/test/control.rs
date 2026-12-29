#![allow(non_snake_case)]
use std::{sync::OnceLock, time::Instant};

pub fn now() -> f64 {
    static START: OnceLock<Instant> = OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_nanos() as f64
}

pub fn report(name: &str, value: f64) {
    println!("{name} {value}");
}

#[inline(always)]
fn block<T>(data: &[T], i: usize, checked: bool) -> &[T; 8] {
    if checked {
        data[i..i + 8].try_into().unwrap()
    } else {
        // Both callers validate equal lengths divisible by eight before stepping by eight.
        unsafe { &*data.as_ptr().add(i).cast::<[T; 8]>() }
    }
}

pub fn handDot(a: &[f32], b: &[f32], checked: bool) -> f32 {
    assert!(a.len() % 8 == 0 && a.len() == b.len());
    let mut total = 0.0;
    for i in (0..a.len()).step_by(8) {
        let x = block(a, i, checked);
        let y = block(b, i, checked);
        let mut sum = 0.0;
        for j in 0..8 {
            sum += x[j] * y[j];
        }
        total += sum;
    }
    total
}

pub fn handAdd(a: &[f32], b: &[f32], z: &mut [f32], checked: bool) {
    assert!(a.len() % 8 == 0 && a.len() == b.len() && a.len() == z.len());
    for i in (0..a.len()).step_by(8) {
        let x = block(a, i, checked);
        let y = block(b, i, checked);
        let output: &mut [f32; 8] = if checked {
            (&mut z[i..i + 8]).try_into().unwrap()
        } else {
            // The last iteration starts at z.len() - 8 and z is exclusively borrowed.
            unsafe { &mut *z.as_mut_ptr().add(i).cast::<[f32; 8]>() }
        };
        for j in 0..8 {
            output[j] += x[j] * y[j];
        }
    }
}

pub fn handLanes(a: &[i16], output: &mut [i16], operation: u32) {
    assert!(a.len() % 8 == 0 && a.len() == output.len());
    const ORDER: [usize; 8] = [2, 0, 1, 5, 7, 4, 6, 3];
    for (x, z) in a
        .as_chunks::<8>()
        .0
        .iter()
        .zip(output.as_chunks_mut::<8>().0)
    {
        for j in 0..8 {
            z[j] = match operation {
                0 => z[j].wrapping_add(x[ORDER[j]]),
                1 => z[j].saturating_add(x[j]),
                2 => z[j].wrapping_add(if j % 2 == 0 { x[j] } else { -1 }),
                _ => panic!("unknown lane operation"),
            };
        }
    }
}
