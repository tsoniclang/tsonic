// The environment belongs to the verified owner. A read of a function
// copies its two words. Calling the erased entry requires a matching table.
pub struct Code<F: 'static> {
    pub call: F,
}

#[derive(Clone, Copy)]
pub struct Function<F: 'static> {
    pub environment: *mut (),
    pub code: &'static Code<F>,
}

impl<F: 'static> Function<F> {
    pub const fn plain(code: &'static Code<F>) -> Self {
        Self { environment: std::ptr::null_mut(), code }
    }
}

#[test]
fn declared_entry_and_arrow_share_one_signature() {
    type Unary = Function<unsafe fn(*mut (), i32) -> Result<i32, crate::Failure>>;
    fn next(value: i32) -> i32 { value.wrapping_add(1) }
    let f = Unary::plain(&Code { call: |_, x| Ok(next(x)) });
    let g = Unary::plain(&Code { call: |_, x| Ok(-x) });
    for (function, expected) in [(f, 4), (g, -3)] {
        let result = unsafe { (function.code.call)(function.environment, 3) };
        assert_eq!(result.unwrap(), expected);
    }
    assert_eq!(size_of::<Option<Unary>>(), size_of::<usize>() * 2);
}
