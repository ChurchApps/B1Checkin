import ExpoModulesCore
import UIKit

public class PrinterHelperModule: Module {
    private struct Target {
        var brand = "Brother"
        var model = ""
        var address = ""
    }

    private let providers: [String: PrintProvider] = ["Brother": BrotherProvider(), "Zebra": ZebraProvider(), "Other": OtherProvider()]
    private let printing = DispatchQueue(label: "church.b1.checkin.printing")
    private let lock = NSLock()
    private var latestJob = 0
    private var target = Target()

    public func definition() -> ModuleDefinition {
        Name("PrinterHelper")

        Events("StatusUpdated", "onError", "onEvent")

        AsyncFunction("scan") { () -> String in
            self.scan()
        }

        Function("checkInit") { (ip: String, model: String, brand: String) in
            self.locked { self.target = Target(brand: self.providers[brand] == nil ? "Brother" : brand, model: model, address: ip) }
            self.event("Model Selected", "Printer Model - \(model)")
            self.sendEvent("StatusUpdated", ["status": ip.isEmpty ? "No Printer" : ip])
        }

        // Answers through onEvent and onError. Only the newest job reports, so a slow old one cannot be taken for a retry.
        Function("printUris") { (uriList: String) in
            let (job, printer) = self.locked { () -> (Int, Target) in
                self.latestJob += 1
                return (self.latestJob, self.target)
            }
            self.printing.async {
                do {
                    try self.print(uriList.components(separatedBy: ",").filter { !$0.isEmpty }, on: printer, job: job)
                } catch {
                    if self.isLatest(job) {
                        self.sendEvent("onError", ["source": "PrinterHelperModule.swift", "message": "Print failed: \(error.localizedDescription)"])
                    }
                }
            }
        }
    }

    private func scan() -> String {
        var found: [String] = []
        let searches = DispatchGroup()
        for (brand, provider) in providers {
            DispatchQueue.global().async(group: searches) {
                let printers = provider.scan()
                self.locked { found += printers.map { "\(brand)~\($0)" } }
                self.event("Scan", "\(brand) - \(printers.count)")
            }
        }
        searches.wait()
        return found.joined(separator: ",")
    }

    private func print(_ uris: [String], on printer: Target, job: Int) throws {
        guard isLatest(job) else { return }
        guard !printer.address.isEmpty, let provider = providers[printer.brand] else { throw PrintFailure("No printer selected") }
        try provider.print(try uris.map(load), to: printer.address, model: printer.model) {
            guard self.isLatest(job) else { throw PrintFailure("Replaced by a newer print job") }
            self.event("Print", "Success - Print Image")
        }
    }

    /// react-native-view-shot answers with a bare path on iOS, which URL(string:) would not treat as a file.
    private func load(_ uri: String) throws -> Label {
        let url = uri.hasPrefix("file://") ? URL(string: uri) : URL(fileURLWithPath: uri)
        guard let url = url, let image = UIImage(contentsOfFile: url.path)?.cgImage else { throw PrintFailure("Could not read the label image") }
        return Label(url: url, image: image)
    }

    private func isLatest(_ job: Int) -> Bool { locked { job == latestJob } }

    private func locked<T>(_ work: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return work()
    }

    private func event(_ type: String, _ message: String) {
        sendEvent("onEvent", ["eventType": type, "source": "PrinterHelperModule.swift", "message": message])
    }
}
