package church.b1.checkin.printer

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private const val PORT = 9100
private const val CONNECT_TIMEOUT_MS = 5000
private const val JOB_TIMEOUT_SECONDS = 30L
private const val CLOSE_TIMEOUT_MS = 500

/** Any network printer that takes ZPL, TSPL or ESC/POS on the raw printing port. These are entered by IP address, so there is no scan. */
class OtherProvider : PrintProvider {
    override fun scan() = emptyList<String>()

    override fun print(address: String, model: String, labels: List<Bitmap>, printed: () -> Unit) {
        val format = LabelFormat.of(model) ?: throw IOException("Unknown printer type: $model")
        val watchdog = Executors.newSingleThreadScheduledExecutor()
        try {
            Socket().use { socket ->
                // A printer that is out of paper stops reading, which would block the write for good.
                watchdog.schedule({ socket.close() }, JOB_TIMEOUT_SECONDS, TimeUnit.SECONDS)
                socket.connect(InetSocketAddress(address, PORT), CONNECT_TIMEOUT_MS)
                for (label in labels) {
                    socket.getOutputStream().write(LabelEncoder.encode(format, gray(label, format)))
                    printed()
                }
                finish(socket)
            }
        } finally {
            watchdog.shutdownNow()
        }
    }

    /** Closing with an unread reply waiting would reset the connection and could lose the last label. */
    private fun finish(socket: Socket) {
        try {
            socket.shutdownOutput()
            socket.soTimeout = CLOSE_TIMEOUT_MS
            val reply = ByteArray(256)
            val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(2L * CLOSE_TIMEOUT_MS)
            while (System.nanoTime() < deadline && socket.getInputStream().read(reply) >= 0) { /* discard */ }
        } catch (_: SocketTimeoutException) {
        } catch (_: IOException) {
            // Every label is already with the printer.
        }
    }

    private fun gray(label: Bitmap, format: LabelFormat): ByteArray {
        val scaled = Bitmap.createBitmap(format.width, format.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(scaled)
        canvas.drawColor(Color.WHITE)
        canvas.drawBitmap(label, null, Rect(0, 0, format.width, format.height), Paint(Paint.FILTER_BITMAP_FLAG))
        val pixels = IntArray(format.width * format.height)
        scaled.getPixels(pixels, 0, format.width, 0, 0, format.width, format.height)
        scaled.recycle()
        return ByteArray(pixels.size) { ((Color.red(pixels[it]) * 299 + Color.green(pixels[it]) * 587 + Color.blue(pixels[it]) * 114) / 1000).toByte() }
    }
}
