package church.b1.checkin.printer

/** Turns a label picture into the bytes a printer language expects. LabelEncoder.swift is the same code for iOS. */
enum class LabelLanguage(val prefix: String) {
    ZPL("ZPL"),
    TSPL("TSPL"),
    ESC_POS("ESC/POS")
}

/** The printer behind a model name from PrinterList.ts, such as "ZPL 203 dpi", and the size a label has on it in dots. */
class LabelFormat private constructor(val language: LabelLanguage, val width: Int, val height: Int) {
    companion object {
        // Labels are 3.5 x 1.1 inches; a receipt printer uses the full width of its 80 mm roll.
        fun of(model: String): LabelFormat? {
            val language = LabelLanguage.entries.find { model.startsWith(it.prefix + " ") } ?: return null
            return when {
                language == LabelLanguage.ESC_POS -> LabelFormat(language, 576, 181)
                model.endsWith("300 dpi") -> LabelFormat(language, 1048, 330)
                else -> LabelFormat(language, 712, 223)
            }
        }
    }
}

object LabelEncoder {
    /** Small text is mostly soft edges, so anything darker than light gray prints, or thin strokes would vanish. */
    private const val WHITE_FROM = 190

    /** [gray] holds one brightness byte per dot, row by row. */
    fun encode(format: LabelFormat, gray: ByteArray): ByteArray {
        val rowBytes = (format.width + 7) / 8
        val black = blackBits(format, gray, rowBytes)
        return when (format.language) {
            LabelLanguage.ZPL -> {
                val hex = black.joinToString("") { "%02X".format(it) }
                "^XA^FO0,0^GFA,${black.size},${black.size},$rowBytes,$hex^FS^XZ\n".toByteArray(Charsets.US_ASCII)
            }
            // The printer keeps its own calibrated label size. In TSPL bitmaps a set bit is white.
            LabelLanguage.TSPL -> "CLS\r\nBITMAP 0,0,$rowBytes,${format.height},0,".toByteArray(Charsets.US_ASCII) +
                ByteArray(black.size) { black[it].toInt().inv().toByte() } +
                "\r\nPRINT 1,1\r\n".toByteArray(Charsets.US_ASCII)
            // Reset, raster image, then feed past the cutter and cut.
            LabelLanguage.ESC_POS -> bytes(0x1B, 0x40, 0x1D, 0x76, 0x30, 0, rowBytes % 256, rowBytes / 256, format.height % 256, format.height / 256) +
                black + bytes(0x1D, 0x56, 66, 0)
        }
    }

    /** The largest size with the same shape that fits the media. A limit of 0 is unknown, and nothing is ever enlarged. */
    fun fit(width: Int, height: Int, maxWidth: Int, maxHeight: Int): Pair<Int, Int> {
        val scale = minOf(1.0, if (maxWidth > 0) maxWidth.toDouble() / width else 1.0, if (maxHeight > 0) maxHeight.toDouble() / height else 1.0)
        return maxOf(1, (width * scale).toInt()) to maxOf(1, (height * scale).toInt())
    }

    private fun blackBits(format: LabelFormat, gray: ByteArray, rowBytes: Int): ByteArray {
        val bits = ByteArray(rowBytes * format.height)
        for (y in 0 until format.height) for (x in 0 until format.width) {
            if (gray[y * format.width + x].toInt() and 0xFF >= WHITE_FROM) continue
            val at = y * rowBytes + x / 8
            bits[at] = (bits[at].toInt() or (0x80 shr (x % 8))).toByte()
        }
        return bits
    }

    private fun bytes(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }
}
