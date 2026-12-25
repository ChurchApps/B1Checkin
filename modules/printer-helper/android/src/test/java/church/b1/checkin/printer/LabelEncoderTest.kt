package church.b1.checkin.printer

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LabelEncoderTest {
    /** A white label with its first dot black, so the first data byte is 0x80. */
    private fun encoded(model: String): Pair<LabelFormat, ByteArray> {
        val format = LabelFormat.of(model)!!
        val gray = ByteArray(format.width * format.height) { -1 }
        gray[0] = 0
        return format to LabelEncoder.encode(format, gray)
    }

    @Test fun everyListedModelHasAFormat() {
        val sizes = listOf("ZPL 203 dpi", "ZPL 300 dpi", "TSPL 203 dpi", "TSPL 300 dpi", "ESC/POS 80 mm").map { LabelFormat.of(it)!!.run { width to height } }
        assertEquals(listOf(712 to 223, 1048 to 330, 712 to 223, 1048 to 330, 576 to 181), sizes)
        assertNull(LabelFormat.of("QL-820NWB"))
    }

    @Test fun zplIsAnAsciiHexField() {
        val text = encoded("ZPL 203 dpi").second.toString(Charsets.US_ASCII)
        assertTrue(text.startsWith("^XA^FO0,0^GFA,19847,19847,89,8000"))
        assertTrue(text.endsWith("00^FS^XZ\n"))
        assertEquals("^XA^FO0,0^GFA,19847,19847,89,".length + 19847 * 2 + "^FS^XZ\n".length, text.length)
    }

    @Test fun tsplBitsAreInverted() {
        val (format, data) = encoded("TSPL 300 dpi")
        val head = "CLS\r\nBITMAP 0,0,131,330,0,".toByteArray()
        assertArrayEquals(head + byteArrayOf(0x7F, -1), data.copyOf(head.size + 2))
        assertEquals("\r\nPRINT 1,1\r\n", data.takeLast(13).toByteArray().toString(Charsets.US_ASCII))
        assertEquals(head.size + 131 * format.height + 13, data.size)
    }

    @Test fun escPosIsARasterImageThenACut() {
        val (_, data) = encoded("ESC/POS 80 mm")
        assertArrayEquals(byteArrayOf(0x1B, 0x40, 0x1D, 0x76, 0x30, 0, 72, 0, 181.toByte(), 0, 0x80.toByte(), 0), data.copyOf(12))
        assertArrayEquals(byteArrayOf(0x1D, 0x56, 66, 0), data.takeLast(4).toByteArray())
        assertEquals(10 + 72 * 181 + 4, data.size)
    }

    @Test fun fitShrinksButNeverEnlarges() {
        assertEquals(812 to 255, LabelEncoder.fit(1440, 453, 812, 1218))
        assertEquals(635 to 200, LabelEncoder.fit(1440, 453, 812, 200))
        assertEquals(600 to 188, LabelEncoder.fit(600, 188, 812, 1218))
        assertEquals(1440 to 453, LabelEncoder.fit(1440, 453, 0, 0))
    }
}
