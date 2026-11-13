/// One motion token from the design: a spring, or an ease-out for fades.
enum MotionSpec: Equatable, Sendable {
    /// Settles in about `response` seconds; `damping` 1 never goes over, less goes a little over.
    case spring(response: Double, damping: Double)
    case easeOut(duration: Double)
}
