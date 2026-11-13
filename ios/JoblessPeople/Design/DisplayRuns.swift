import Foundation

/// A Marcellus line cut into runs, so its numbers can be set in Mona Sans (brand book: Mona Sans
/// for everything read or tapped, including all numbers).
enum DisplayRuns {
    struct Run: Equatable {
        let text: String
        let isNumber: Bool
    }

    /// A number starts with a digit and runs on through digits and colons ("20", "8:30").
    static func split(_ line: String) -> [Run] {
        var runs: [Run] = []
        var current = ""
        var inNumber = false
        for character in line {
            let isNumber = (character.isASCII && character.isNumber) || (inNumber && character == ":")
            if isNumber != inNumber, !current.isEmpty {
                runs.append(Run(text: current, isNumber: inNumber))
                current = ""
            }
            inNumber = isNumber
            current.append(character)
        }
        if !current.isEmpty { runs.append(Run(text: current, isNumber: inNumber)) }
        return runs
    }
}
