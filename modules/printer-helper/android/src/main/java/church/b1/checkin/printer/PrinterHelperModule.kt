package church.b1.checkin.printer

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

private const val SOURCE = "PrinterHelperModule.kt"

class PrinterHelperModule : Module() {
    private class Target(val brand: String, val model: String, val address: String)

    private val providers: Map<String, PrintProvider> = mapOf(
        "Brother" to BrotherProvider { appContext.reactContext },
        "Zebra" to ZebraProvider(),
        "Other" to OtherProvider()
    )
    private val printing = Executors.newSingleThreadExecutor()
    private val latestJob = AtomicInteger()
    @Volatile private var target = Target("Brother", "", "")

    override fun definition() = ModuleDefinition {
        Name("PrinterHelper")

        Events("StatusUpdated", "onError", "onEvent")

        AsyncFunction("scan") { scan() }

        Function("checkInit") { ip: String, model: String, brand: String ->
            target = Target(if (brand in providers) brand else "Brother", model, ip)
            event("Model Selected", "Printer Model - $model")
            sendEvent("StatusUpdated", bundleOf("status" to ip.ifEmpty { "No Printer" }))
        }

        // Answers through onEvent and onError. Only the newest job reports, so a slow old one cannot be taken for a retry.
        Function("printUris") { uriList: String ->
            val job = latestJob.incrementAndGet()
            val printer = target
            printing.execute {
                try {
                    print(printer, uriList.split(",").filter { it.isNotEmpty() }, job)
                } catch (e: Throwable) {
                    if (job == latestJob.get()) error("Print failed: ${e.message ?: e.javaClass.simpleName}")
                }
            }
            Unit
        }

        OnDestroy { printing.shutdown() }
    }

    private fun scan(): String {
        val pool = Executors.newFixedThreadPool(providers.size)
        try {
            val searches = providers.map { (brand, provider) -> brand to pool.submit(Callable { provider.scan() }) }
            return searches.flatMap { (brand, search) ->
                try {
                    search.get().also { event("Scan", "$brand - ${it.size}") }.map { "$brand~$it" }
                } catch (e: Exception) {
                    // One brand's search failing must not hide the printers another found.
                    event("Scan", "$brand failed: ${e.cause?.message ?: e.message}")
                    emptyList()
                }
            }.joinToString(",")
        } finally {
            pool.shutdown()
        }
    }

    private fun print(printer: Target, uris: List<String>, job: Int) {
        if (job != latestJob.get()) return
        if (printer.address.isEmpty()) throw IOException("No printer selected")
        val labels = uris.map(::load)
        providers.getValue(printer.brand).print(printer.address, printer.model, labels) {
            if (job != latestJob.get()) throw IOException("Replaced by a newer print job")
            event("Print", "Success - Print Image")
        }
    }

    private fun load(uri: String): Bitmap {
        val resolver = appContext.reactContext?.contentResolver ?: throw IOException("The app is closing")
        return resolver.openInputStream(Uri.parse(uri))?.use(BitmapFactory::decodeStream) ?: throw IOException("Could not read the label image")
    }

    private fun event(type: String, message: String) = sendEvent("onEvent", bundleOf("eventType" to type, "source" to SOURCE, "message" to message))

    private fun error(message: String) = sendEvent("onError", bundleOf("source" to SOURCE, "message" to message))
}
