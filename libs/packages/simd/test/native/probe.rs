use tsonic_runtime::{BF16, F16};
use tsonic_simd::{vector::*, whole::*};
fn main() {
    let a = Packed::new(&[1e20f32, 1., -1e20, 1., 2.], 10);
    assert_eq!(a.ordered(), 3.);
    assert_eq!(Packed::new(&[255u8, 2], 4).ordered(), 1);
    assert_eq!(Packed::new(&[1.0f64; 513], 11).ordered(), 513.);
    assert_eq!(
        Packed::new(&[1.0f64; 513], 11).plus(&Packed::new(&[2.; 513], 11)),
        [3.; 513]
    );
    let x = Packed::new(&[1.0f32; 5], 10);
    assert_eq!(x.lane(4), 1.0);
    assert_eq!(x.multiplyAdd(&x, &x), [2.; 5]);
    assert_eq!(
        Packed::new(&[F16::from_bits(0x3c00); 2], 8)
            .ordered()
            .to_f64(),
        2.
    );
    assert_eq!(
        Packed::new(&[BF16::from_bits(0x3f80); 2], 9)
            .ordered()
            .to_f64(),
        2.
    );
    assert_eq!(masked(&[], u32::MAX, &[0, 0], &[7, 8]), [7, 8]);
    assert_eq!(masked(&[1, 2], 1, &[255, 0], &[8, 9]), [2, 9]);
    assert!(within(&[], 0));
    assert!(!within(&[0, 2], 2));
    assert_eq!(intersection(&[7u32], &[3]), [3]);
    assert_eq!(leftShift(&[127i8], 1), [-2]);
    assert_eq!(limitedSum(&[126i8, -127], &[2, -2], 0), [127, -128]);
    assert_eq!(limitedSum(&[u64::MAX], &[1], 7), [u64::MAX]);
    // Checked indices into the three-element source and a complete destination range.
    let data = [0i32, 10, 20, 30];
    assert_eq!(unsafe { gathered(&data[1..], &[2, 0, 2], 2) }, [30, 10, 30]);
    let p = Packed::new(&unsafe { loaded::<_, 3>(&data, 1, 3, 2) }, 2);
    let mut dest = [0; 4];
    unsafe { p.store(&mut dest, 1) };
    assert_eq!(dest, data);
    assert_eq!(unsafe { reordered(&p.lanes(), &[1, 0, 1]) }, [20, 10, 20]);
    let empty = Packed::new(&unsafe { loaded::<i32, 0>(&[], 0, 0, 2) }, 2);
    unsafe { empty.store(&mut [], 0) };
    assert_eq!(empty.ordered(), 0);
}
