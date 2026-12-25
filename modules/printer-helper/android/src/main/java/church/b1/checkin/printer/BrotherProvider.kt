package church.b1.checkin.printer

import android.content.Context
import android.graphics.Bitmap
import com.brother.ptouch.sdk.Printer
import com.brother.sdk.lmprinter.Channel
import com.brother.sdk.lmprinter.OpenChannelError
import com.brother.sdk.lmprinter.PrintError
import com.brother.sdk.lmprinter.PrinterDriverGenerator
import com.brother.sdk.lmprinter.PrinterModel
import com.brother.sdk.lmprinter.setting.PrintImageSettings
import com.brother.sdk.lmprinter.setting.QLPrintSettings
import java.io.IOException

class BrotherProvider(private val context: () -> Context?) : PrintProvider {
    private val models = mapOf(
        "QL-1100" to PrinterModel.QL_1100,
        "QL-1110NWB" to PrinterModel.QL_1110NWB,
        "QL-1115NWB" to PrinterModel.QL_1115NWB,
        "QL-580N" to PrinterModel.QL_580N,
        "QL-710W" to PrinterModel.QL_710W,
        "QL-720NW" to PrinterModel.QL_720NW,
        "QL-800" to PrinterModel.QL_800,
        "QL-810W" to PrinterModel.QL_810W,
        "QL-820NWB" to PrinterModel.QL_820NWB
    )

    override fun scan() = Printer().getNetPrinters(models.keys.toTypedArray()).map { "${it.modelName}~${it.ipAddress}" }

    override fun print(address: String, model: String, labels: List<Bitmap>, printed: () -> Unit) {
        val opened = PrinterDriverGenerator.openChannel(Channel.newWifiChannel(address))
        if (opened.error.code != OpenChannelError.ErrorCode.NoError) throw IOException("Could not connect to $address: ${opened.error.code}")
        val driver = opened.driver
        try {
            // A scan reports the name with the brand in front ("Brother QL-820NWB").
            val settings = QLPrintSettings(models[model.removePrefix("Brother ").trim()] ?: PrinterModel.QL_1110NWB)
            settings.setPrintOrientation(PrintImageSettings.Orientation.Landscape)
            settings.setLabelSize(QLPrintSettings.LabelSize.DieCutW29H90)
            settings.setAutoCut(true)
            context()?.let { settings.setWorkPath((it.getExternalFilesDir(null) ?: it.filesDir).path) }
            for (label in labels) {
                val error = driver.printImage(label, settings)
                if (error.code != PrintError.ErrorCode.NoError) throw IOException("${error.code} - ${error.errorDescription}")
                printed()
            }
        } finally {
            driver.closeChannel()
        }
    }
}
