package church.b1.checkin.printer

import android.graphics.Bitmap

interface PrintProvider {
    /** Finds printers on the network, each as "model~address". Blocks until the search ends. */
    fun scan(): List<String>

    /** Prints every label in order, calling [printed] after each. Blocks, and throws when a label cannot be sent. */
    fun print(address: String, model: String, labels: List<Bitmap>, printed: () -> Unit)
}
