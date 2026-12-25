import Foundation

/// Turns a label picture into the bytes a printer language expects. LabelEncoder.kt is the same code for Android.
enum LabelLanguage: String, CaseIterable {
    case zpl = "ZPL"
    case tspl = "TSPL"
    case escPos = "ESC/POS"
}

/// The printer behind a model name from PrinterList.ts, such as "ZPL 203 dpi", and the size a label has on it in dots.
struct LabelFormat {
    let language: LabelLanguage
    let width: Int
    let height: Int

    // Labels are 3.5 x 1.1 inches; a receipt printer uses the full width of its 80 mm roll.
    init?(model: String) {
        guard let language = LabelLanguage.allCases.first(where: { model.hasPrefix($0.rawValue + " ") }) else { return nil }
        self.language = language
        if language == .escPos {
            (width, height) = (576, 181)
        } else if model.hasSuffix("300 dpi") {
            (width, height) = (1048, 330)
        } else {
            (width, height) = (712, 223)
        }
    }
}

enum LabelEncoder {
    /// Small text is mostly soft edges, so anything darker than light gray prints, or thin strokes would vanish.
    private static let whiteFrom: UInt8 = 190

    /// `gray` holds one brightness byte per dot, row by row.
    static func encode(_ format: LabelFormat, gray: [UInt8]) -> Data {
        let rowBytes = (format.width + 7) / 8
        let black = blackBits(format, gray: gray, rowBytes: rowBytes)
        switch format.language {
        case .zpl:
            let digits = Array("0123456789ABCDEF".utf8)
            var data = Data("^XA^FO0,0^GFA,\(black.count),\(black.count),\(rowBytes),".utf8)
            for byte in black { data.append(contentsOf: [digits[Int(byte >> 4)], digits[Int(byte & 15)]]) }
            return data + Data("^FS^XZ\n".utf8)
        case .tspl:
            // The printer keeps its own calibrated label size. In TSPL bitmaps a set bit is white.
            return Data("CLS\r\nBITMAP 0,0,\(rowBytes),\(format.height),0,".utf8) + Data(black.map { ~$0 }) + Data("\r\nPRINT 1,1\r\n".utf8)
        case .escPos:
            // Reset, raster image, then feed past the cutter and cut.
            let head: [UInt8] = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0, UInt8(rowBytes % 256), UInt8(rowBytes / 256), UInt8(format.height % 256), UInt8(format.height / 256)]
            return Data(head) + Data(black) + Data([0x1D, 0x56, 66, 0])
        }
    }

    private static func blackBits(_ format: LabelFormat, gray: [UInt8], rowBytes: Int) -> [UInt8] {
        var bits = [UInt8](repeating: 0, count: rowBytes * format.height)
        for y in 0..<format.height {
            for x in 0..<format.width where gray[y * format.width + x] < whiteFrom {
                bits[y * rowBytes + x / 8] |= 0x80 >> UInt8(x % 8)
            }
        }
        return bits
    }
}
