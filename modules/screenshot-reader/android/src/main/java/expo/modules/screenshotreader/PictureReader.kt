package expo.modules.screenshotreader

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Rect
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.Closeable
import java.io.IOException

/** Reads the text, contents and fingerprint of one picture. Everything runs on the phone. */
internal class PictureReader : Closeable {
  private val latinReader = lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
  private val hindiReader = lazy { TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build()) }
  private val labeller = lazy { ImageLabeling.getClient(ImageLabelerOptions.Builder().setConfidenceThreshold(0.6f).build()) }

  private class Line(val text: String, val box: Rect, val confidence: Float, val words: List<Rect>)

  fun read(resolver: ContentResolver, uri: Uri, hindi: Boolean, labels: Boolean): Map<String, Any?> {
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open(resolver, uri) { BitmapFactory.decodeStream(it, null, size) }
    val width = size.outWidth
    val height = size.outHeight
    if (width <= 0 || height <= 0) throw IOException("Not an image")

    val times = Times()
    val lines = ArrayList<Map<String, Any?>>()
    val prices = ArrayList<Map<String, Any?>>()
    var reduced: Bitmap? = null
    forEachTile(resolver, uri, width, height) { tile, top, scale ->
      times.mark("open")
      // A normal screenshot is already in memory whole, so there is no need to decode the file a second time.
      if (height <= width * TALL) reduced = half(tile)
      val reading = readLines(tile, hindi, times)
      for ((word, box) in reading.prices) {
        prices += mapOf("t" to word, "x" to box.exactCenterX() / scale / width, "y" to (box.exactCenterY() / scale + top) / height)
      }
      for (l in reading.lines) {
        lines += mapOf(
          "t" to l.text,
          "x" to l.box.left / scale / width,
          "y" to (l.box.top / scale + top) / height,
          "w" to l.box.width() / scale / width,
          "h" to l.box.height() / scale / height,
          "c" to l.confidence.toDouble(),
          "wx" to l.words.flatMap { listOf(it.left / scale / width, it.width() / scale / width) },
        )
      }
    }

    val small = reduced ?: open(resolver, uri) {
      BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sampleFor(maxOf(width, height), 640) })
    } ?: throw IOException("Could not decode image")
    try {
      val found = if (labels) label(small) else emptyList()
      times.mark("labels")
      return mapOf("lines" to lines, "prices" to prices, "labels" to found, "hash" to hash(small), "grid" to colours(small))
    } finally {
      small.recycle()
      times.mark("rest")
      times.report("${width}x$height")
    }
  }

  /** Where the time goes, in numbers only. Silent unless switched on: adb shell setprop log.tag.ScreenshotReader DEBUG */
  private class Times {
    private val on = Log.isLoggable(TAG, Log.DEBUG)
    private val out = StringBuilder()
    private var last = SystemClock.elapsedRealtime()

    fun mark(what: String) {
      if (!on) return
      val now = SystemClock.elapsedRealtime()
      out.append(' ').append(what).append('=').append(now - last)
      last = now
    }

    fun report(name: String) {
      if (on) Log.d(TAG, name + out)
    }
  }

  /** Always a new bitmap, because the one passed in is recycled as soon as its text has been read. */
  private fun half(bitmap: Bitmap): Bitmap {
    val by = if (maxOf(bitmap.width, bitmap.height) >= 1280) 2 else 1
    val scaled = Bitmap.createScaledBitmap(bitmap, maxOf(bitmap.width / by, 1), maxOf(bitmap.height / by, 1), true)
    return if (scaled === bitmap) bitmap.copy(Bitmap.Config.ARGB_8888, false) else scaled
  }

  /**
   * Hands over the picture in pieces about as tall as a normal screen. Long scrolling screenshots can be 20,000 pixels
   * high: too big to hold in memory at once, and text recognition misses most of a picture that shape.
   */
  private fun forEachTile(resolver: ContentResolver, uri: Uri, width: Int, height: Int, use: (Bitmap, Int, Double) -> Unit) {
    if (height <= width * TALL) {
      val sample = BitmapFactory.Options().apply { inSampleSize = sampleFor(width, TARGET_WIDTH) }
      val whole = open(resolver, uri) { BitmapFactory.decodeStream(it, null, sample) } ?: throw IOException("Could not decode image")
      try {
        use(whole, 0, whole.width.toDouble() / width)
      } finally {
        whole.recycle()
      }
      return
    }

    val decoder = open(resolver, uri) {
      @Suppress("DEPRECATION") BitmapRegionDecoder.newInstance(it, false)
    } ?: throw IOException("Could not decode image")
    try {
      val tileHeight = (width * 2.0).toInt()
      val step = tileHeight - width / 6 // The overlap keeps lines on a seam whole in at least one tile.
      var top = 0
      while (top < height) {
        val bottom = minOf(top + tileHeight, height)
        val sample = BitmapFactory.Options().apply { inSampleSize = sampleFor(width, TARGET_WIDTH) }
        val tile = decoder.decodeRegion(Rect(0, top, width, bottom), sample)
        try {
          use(tile, top, tile.width.toDouble() / width)
        } finally {
          tile.recycle()
        }
        if (bottom == height) break
        top += step
      }
    } finally {
      decoder.recycle()
    }
  }

  private class Reading(val lines: List<Line>, val prices: List<Pair<String, Rect>> = emptyList())

  private fun readLines(bitmap: Bitmap, hindi: Boolean, times: Times): Reading {
    val latin = recognise(latinReader.value, bitmap)
    times.mark("latin")
    if (!hindi) return Reading(latin)
    // The Latin reader turns Hindi into nonsense, so where the Hindi reader found Hindi, trust that instead. It cannot
    // replace the Latin reader, though: tried on English screens, it swaps digits for lookalikes from other scripts.
    val both = recognise(hindiReader.value, bitmap)
    times.mark("hindi")
    val devanagari = both.filter { l -> l.text.any { it in '\u0900'..'\u097F' } }
    // It does know the rupee sign, which the Latin reader takes for a 7 or a T. JavaScript puts the two together.
    val prices = both.flatMap { l -> l.text.split(' ').zip(l.words) }
      .filter { (word, _) -> word.length > 1 && word[0].code > 127 && !word[0].isDigit() && word[1].isDigit() }
    return Reading(latin.filterNot { l -> devanagari.any { covers(it.box, l.box) } } + devanagari, prices)
  }

  private fun covers(a: Rect, b: Rect): Boolean {
    val both = Rect()
    if (!both.setIntersect(a, b)) return false
    return both.width().toLong() * both.height() * 2 > b.width().toLong() * b.height()
  }

  private fun recognise(reader: TextRecognizer, bitmap: Bitmap): List<Line> {
    val text: Text = Tasks.await(reader.process(InputImage.fromBitmap(bitmap, 0)))
    return text.textBlocks.flatMap { it.lines }.mapNotNull { line ->
      val box = line.boundingBox ?: return@mapNotNull null
      val words = line.elements.filter { it.boundingBox != null && it.text.isNotBlank() }
      if (words.isEmpty()) return@mapNotNull null
      Line(words.joinToString(" ") { it.text.trim() }, box, line.confidence, words.map { it.boundingBox!! })
    }
  }

  private fun label(bitmap: Bitmap): List<Map<String, Any?>> =
    Tasks.await(labeller.value.process(InputImage.fromBitmap(bitmap, 0))).map { mapOf("name" to it.text, "c" to it.confidence.toDouble()) }

  /** One bit per pair of neighbours in a 9 by 8 grid of average brightness. Near-identical pictures get near-identical bits. */
  private fun hash(bitmap: Bitmap): String {
    val w = 9 * CELL
    val h = 8 * CELL
    val scaled = Bitmap.createScaledBitmap(bitmap, w, h, true)
    val pixels = IntArray(w * h)
    scaled.getPixels(pixels, 0, w, 0, 0, w, h)
    if (scaled !== bitmap) scaled.recycle()

    val grid = Array(8) { LongArray(9) }
    for (y in 0 until h) for (x in 0 until w) {
      val p = pixels[y * w + x]
      grid[y / CELL][x / CELL] += ((p shr 16 and 0xFF) * 299 + (p shr 8 and 0xFF) * 587 + (p and 0xFF) * 114).toLong()
    }
    val out = StringBuilder(16)
    for (y in 0 until 8) {
      var bits = 0
      for (x in 0 until 8) bits = bits shl 1 or (if (grid[y][x] < grid[y][x + 1]) 1 else 0)
      out.append("%02x".format(bits))
    }
    return out.toString()
  }

  /** Average colour of each cell in a grid 8 wide and 16 high. */
  private fun colours(bitmap: Bitmap): String {
    val w = 8 * CELL
    val h = 16 * CELL
    val scaled = Bitmap.createScaledBitmap(bitmap, w, h, true)
    val pixels = IntArray(w * h)
    scaled.getPixels(pixels, 0, w, 0, 0, w, h)
    if (scaled !== bitmap) scaled.recycle()
    val sums = Array(8 * 16) { IntArray(3) }
    for (y in 0 until h) for (x in 0 until w) {
      val p = pixels[y * w + x]
      val cell = sums[y / CELL * 8 + x / CELL]
      cell[0] += p shr 16 and 0xFF
      cell[1] += p shr 8 and 0xFF
      cell[2] += p and 0xFF
    }
    val n = CELL * CELL
    return sums.joinToString("") { "%02x%02x%02x".format(it[0] / n, it[1] / n, it[2] / n) }
  }

  private fun <T> open(resolver: ContentResolver, uri: Uri, use: (java.io.InputStream) -> T): T =
    (resolver.openInputStream(uri) ?: throw IOException("Could not open image")).use(use)

  /** Largest power-of-two reduction that keeps at least `target` pixels. */
  private fun sampleFor(actual: Int, target: Int): Int {
    var sample = 1
    while (actual / (sample * 2) >= target) sample *= 2
    return sample
  }

  override fun close() {
    if (latinReader.isInitialized()) latinReader.value.close()
    if (hindiReader.isInitialized()) hindiReader.value.close()
    if (labeller.isInitialized()) labeller.value.close()
  }

  private companion object {
    /** Text on a phone screen is comfortably readable at this width, and going larger only costs time. */
    const val TARGET_WIDTH = 900
    const val TALL = 2.6
    const val TAG = "ScreenshotReader"
    const val CELL = 8
  }
}
