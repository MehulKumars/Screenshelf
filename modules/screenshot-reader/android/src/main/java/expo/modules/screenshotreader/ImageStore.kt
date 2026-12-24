package expo.modules.screenshotreader

import android.content.ContentUris
import android.content.Context
import android.os.Build
import android.provider.MediaStore

/** Finds images through Android's media index, which is far quicker than walking folders. */
internal class ImageStore(private val context: Context) {
  private val collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI

  /** RELATIVE_PATH replaced DATA in Android 10. Both hold the folder names we match on. */
  private val pathColumn =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) MediaStore.Images.Media.RELATIVE_PATH
    else @Suppress("DEPRECATION") MediaStore.Images.Media.DATA

  fun list(everything: Boolean, folders: List<String>): List<Map<String, Any?>> {
    val where = StringBuilder()
    val args = mutableListOf<String>()
    if (!everything) {
      where.append("($pathColumn LIKE ? OR ${MediaStore.Images.Media.DISPLAY_NAME} LIKE ?")
      args += listOf("%screenshot%", "screenshot%")
      if (folders.isNotEmpty()) {
        where.append(" OR ${MediaStore.Images.Media.BUCKET_ID} IN (${folders.joinToString(",") { "?" }})")
        args += folders
      }
      where.append(")")
    }

    val columns = arrayOf(
      MediaStore.Images.Media._ID,
      MediaStore.Images.Media.DISPLAY_NAME,
      MediaStore.Images.Media.WIDTH,
      MediaStore.Images.Media.HEIGHT,
      MediaStore.Images.Media.DATE_TAKEN,
      MediaStore.Images.Media.DATE_ADDED,
    )
    val found = ArrayList<Map<String, Any?>>()
    context.contentResolver.query(
      collection, columns, where.toString().ifEmpty { null }, args.toTypedArray(), "${MediaStore.Images.Media.DATE_ADDED} DESC",
    )?.use { c ->
      while (c.moveToNext()) {
        val id = c.getLong(0)
        // DATE_TAKEN is in milliseconds and often missing for screenshots. DATE_ADDED is in seconds.
        val taken = if (c.isNull(4)) 0L else c.getLong(4)
        found += mapOf(
          "id" to id.toString(),
          "uri" to ContentUris.withAppendedId(collection, id).toString(),
          "filename" to (c.getString(1) ?: ""),
          "width" to c.getInt(2),
          "height" to c.getInt(3),
          // Doubles, because JavaScript has no 64-bit integers.
          "takenAt" to (if (taken > 0) taken else c.getLong(5) * 1000).toDouble(),
        )
      }
    }
    return found
  }

  /** Image folders on the phone with how many pictures each holds, largest first. */
  fun folders(): List<Map<String, Any?>> {
    val names = HashMap<String, String>()
    val counts = HashMap<String, Int>()
    val columns = arrayOf(MediaStore.Images.Media.BUCKET_ID, MediaStore.Images.Media.BUCKET_DISPLAY_NAME)
    context.contentResolver.query(collection, columns, null, null, null)?.use { c ->
      while (c.moveToNext()) {
        val id = c.getString(0) ?: continue
        names[id] = c.getString(1) ?: "Unnamed folder"
        counts[id] = (counts[id] ?: 0) + 1
      }
    }
    return counts.entries.sortedByDescending { it.value }.map { mapOf("id" to it.key, "name" to names[it.key], "count" to it.value) }
  }
}
