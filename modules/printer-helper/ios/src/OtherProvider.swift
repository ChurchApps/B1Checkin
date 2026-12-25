import CoreGraphics
import Foundation
import Network

/// Any network printer that takes ZPL, TSPL or ESC/POS on the raw printing port. These are entered by IP address, so there is no scan.
class OtherProvider: PrintProvider {
    private let connectTimeout: TimeInterval = 5
    private let jobTimeout: TimeInterval = 30

    func scan() -> [String] { [] }

    func print(_ labels: [Label], to address: String, model: String, printed: () throws -> Void) throws {
        guard let format = LabelFormat(model: model) else { throw PrintFailure("Unknown printer type: \(model)") }
        let connection = NWConnection(host: NWEndpoint.Host(address), port: 9100, using: .tcp)
        defer { connection.cancel() }
        let deadline = DispatchTime.now() + jobTimeout

        let connected = DispatchSemaphore(value: 0)
        connection.stateUpdateHandler = { if case .ready = $0 { connected.signal() } }
        connection.start(queue: .global())
        guard connected.wait(timeout: .now() + connectTimeout) == .success else { throw PrintFailure("Could not connect to \(address)") }

        for label in labels {
            try send(LabelEncoder.encode(format, gray: try gray(label.image, format)), on: connection, before: deadline)
            try printed()
        }
        // Ends the stream in order, so closing cannot cut off the last label.
        try? send(nil, on: connection, before: min(deadline, .now() + 1))
    }

    /// A printer that is out of paper stops reading, so waiting has to end by itself.
    private func send(_ data: Data?, on connection: NWConnection, before deadline: DispatchTime) throws {
        let sent = DispatchSemaphore(value: 0)
        var failure: NWError?
        connection.send(content: data, contentContext: data == nil ? .finalMessage : .defaultMessage, isComplete: data == nil, completion: .contentProcessed { error in
            failure = error
            sent.signal()
        })
        guard sent.wait(timeout: deadline) == .success else { throw PrintFailure("The printer stopped responding") }
        if let failure = failure { throw failure }
    }

    private func gray(_ image: CGImage, _ format: LabelFormat) throws -> [UInt8] {
        var pixels = [UInt8](repeating: 255, count: format.width * format.height)
        let drawn = pixels.withUnsafeMutableBytes { buffer -> Bool in
            guard let context = CGContext(data: buffer.baseAddress, width: format.width, height: format.height, bitsPerComponent: 8,
                                          bytesPerRow: format.width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
            context.interpolationQuality = .high
            context.draw(image, in: CGRect(x: 0, y: 0, width: format.width, height: format.height))
            return true
        }
        guard drawn else { throw PrintFailure("Could not draw the label") }
        return pixels
    }
}
