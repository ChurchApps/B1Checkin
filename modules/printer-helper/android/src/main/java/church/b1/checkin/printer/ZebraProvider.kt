package church.b1.checkin.printer

import android.graphics.Bitmap
import com.zebra.sdk.comm.Connection
import com.zebra.sdk.comm.TcpConnection
import com.zebra.sdk.graphics.ZebraImageFactory
import com.zebra.sdk.printer.SGD
import com.zebra.sdk.printer.ZebraPrinterFactory
import com.zebra.sdk.printer.discovery.DiscoveredPrinter
import com.zebra.sdk.printer.discovery.DiscoveryHandler
import com.zebra.sdk.printer.discovery.NetworkDiscoverer
import java.io.IOException
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class ZebraProvider : PrintProvider {
    override fun scan(): List<String> {
        val found = ConcurrentLinkedQueue<String>()
        val finished = CountDownLatch(1)
        var error: String? = null
        NetworkDiscoverer.findPrinters(object : DiscoveryHandler {
            override fun foundPrinter(printer: DiscoveredPrinter) {
                val address = printer.discoveryDataMap["ADDRESS"] ?: return
                found.add("${printer.discoveryDataMap["MODEL"] ?: "Zebra Printer"}~$address")
            }

            override fun discoveryFinished() = finished.countDown()

            override fun discoveryError(message: String?) {
                error = message ?: "Search failed"
                finished.countDown()
            }
        })
        finished.await(15, TimeUnit.SECONDS)
        if (found.isEmpty()) error?.let { throw IOException(it) }
        return found.toList()
    }

    override fun print(address: String, model: String, labels: List<Bitmap>, printed: () -> Unit) {
        val connection = TcpConnection(address, TcpConnection.DEFAULT_ZPL_TCP_PORT)
        try {
            connection.open()
            val graphics = ZebraPrinterFactory.getInstance(connection)
            val printWidth = dots("ezpl.print_width", connection)
            val labelLength = dots("zpl.label_length", connection)
            for (label in labels) {
                val (width, height) = LabelEncoder.fit(label.width, label.height, printWidth, labelLength)
                graphics.printImage(ZebraImageFactory.getImage(label), 0, 0, width, height, false)
                printed()
            }
        } finally {
            connection.close()
        }
    }

    /** A size setting in printer dots, or 0 when the printer does not say. */
    private fun dots(setting: String, connection: Connection) =
        try { SGD.GET(setting, connection).filter(Char::isDigit).toIntOrNull() ?: 0 } catch (_: Exception) { 0 }
}
