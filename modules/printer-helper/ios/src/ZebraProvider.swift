import Foundation

class ZebraProvider: PrintProvider {
    func scan() -> [String] {
        ZebraBridge.discoverPrinters(withTimeout: 15000).map { "Zebra Printer~\($0)" }
    }

    func print(_ labels: [Label], to address: String, model: String, printed: () throws -> Void) throws {
        for label in labels {
            if let message = ZebraBridge.printImage(label.image, toIp: address, port: 9100) { throw PrintFailure(message) }
            try printed()
        }
    }
}
