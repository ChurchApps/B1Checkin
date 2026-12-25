import CoreGraphics
import Foundation

struct PrintFailure: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

/// One label image, on disk and decoded.
struct Label {
    let url: URL
    let image: CGImage
}

protocol PrintProvider {
    /// Finds printers on the network, each as "model~address". Blocks until the search ends.
    func scan() -> [String]

    /// Prints every label in order, calling `printed` after each. Blocks, and throws when a label cannot be sent.
    func print(_ labels: [Label], to address: String, model: String, printed: () throws -> Void) throws
}
