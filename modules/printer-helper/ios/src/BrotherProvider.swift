import BRLMPrinterKit
import Foundation

class BrotherProvider: PrintProvider {
    // BRLMPrinterKit has no QL-1100, QL-580N or QL-800, so each uses the sibling that takes the same label media.
    private let models: [String: BRLMPrinterModel] = [
        "QL-1100": .QL_1110NWB,
        "QL-1110NWB": .QL_1110NWB,
        "QL-1115NWB": .QL_1115NWB,
        "QL-580N": .QL_720NW,
        "QL-710W": .QL_710W,
        "QL-720NW": .QL_720NW,
        "QL-800": .QL_810W,
        "QL-810W": .QL_810W,
        "QL-820NWB": .QL_820NWB
    ]

    func scan() -> [String] {
        var found: [String] = []
        let option = BRLMNetworkSearchOption()
        option.searchDuration = 15
        option.printerList = models.keys.map { "Brother \($0)" }
        _ = BRLMPrinterSearcher.startNetworkSearch(option) { channel in
            let name = channel.extraInfo?.value(forKey: BRLMChannelExtraInfoKeyModelName) as? String ?? ""
            found.append("\(name)~\(channel.channelInfo)")
        }
        return found
    }

    func print(_ labels: [Label], to address: String, model: String, printed: () throws -> Void) throws {
        let opened = BRLMPrinterDriverGenerator.open(BRLMChannel(wifiIPAddress: address))
        guard opened.error.code == .noError, let driver = opened.driver else {
            throw PrintFailure("Could not connect to \(address): error \(opened.error.code.rawValue)")
        }
        defer { driver.closeChannel() }

        // The name can arrive with or without the brand in front.
        let name = model.replacingOccurrences(of: "Brother ", with: "").trimmingCharacters(in: .whitespaces)
        guard let settings = BRLMQLPrintSettings(defaultPrintSettingsWith: models[name] ?? .QL_1110NWB) else {
            throw PrintFailure("No print settings for \(model)")
        }
        settings.labelSize = .dieCutW29H90
        settings.autoCut = true
        settings.printOrientation = .landscape

        for label in labels {
            let error = driver.printImage(with: label.url, settings: settings)
            guard error.code == .noError else { throw PrintFailure("Error \(error.code.rawValue) - \(error.errorDescription)") }
            try printed()
        }
    }
}
