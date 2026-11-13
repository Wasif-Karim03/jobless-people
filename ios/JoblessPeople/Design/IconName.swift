/// The Brush ink icons in design/assets/Icons (all but the stroke step's pointer), drawn tinted.
enum IconName: String, CaseIterable, Codable, Sendable {
    case add, back, breakfast, chat, done, exercise, habits, heat, hydrate, jobs, more, notes, nsdr, plan, puzzles
    case send, settings, sync, today
    case coldExposure = "cold-exposure"
    case dimTheLights = "dim-the-lights"
    case eveningMeal = "evening-meal"
    case lightOnSkin = "light-on-skin"
    case morningSunlight = "morning-sunlight"
    case oneHardThing = "one-hard-thing"
    /// The step is gone (October 12); kept so agent results saved before then still read.
    case physiologicalSigh = "physiological-sigh"
}
