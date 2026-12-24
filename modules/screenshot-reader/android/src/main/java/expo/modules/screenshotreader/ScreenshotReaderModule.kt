package expo.modules.screenshotreader

import android.content.ContentUris
import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import androidx.core.view.WindowCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.FileNotFoundException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class ListOptions : Record {
  /** Every image we may see, not just screenshots. Used when the person picked individual photos. */
  @Field val everything: Boolean = false

  /** Folder ids to include as well as screenshots. */
  @Field val folders: List<String> = emptyList()
}

class ReadOptions : Record {
  @Field val hindi: Boolean = false
  @Field val labels: Boolean = true

  /** iOS only: whether the system may fetch the original from the person's own iCloud library. */
  @Field val allowCloud: Boolean = true
}

class ImageGoneException(id: String) : CodedException("ERR_IMAGE_GONE", "Image $id is no longer on this device", null)

class UnreadableImageException(id: String, cause: Throwable) :
  CodedException("ERR_UNREADABLE", "Could not read image $id: ${generateSequence(cause) { it.cause }.last()}", cause)

class ScreenshotReaderModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val images by lazy { ImageStore(context) }
  private val reader = PictureReader()

  override fun definition() = ModuleDefinition {
    Name("ScreenshotReader")

    AsyncFunction("list") Coroutine { options: ListOptions ->
      withContext(Dispatchers.IO) { images.list(options.everything, options.folders) }
    }

    AsyncFunction("folders") Coroutine { ->
      withContext(Dispatchers.IO) { images.folders() }
    }

    AsyncFunction("read") Coroutine { id: String, options: ReadOptions ->
      withContext(Dispatchers.Default) {
        try {
          reader.read(context.contentResolver, uriOf(id), options.hindi, options.labels)
        } catch (e: FileNotFoundException) {
          throw ImageGoneException(id)
        } catch (e: CodedException) {
          throw e
        } catch (e: Exception) {
          throw UnreadableImageException(id, e)
        } catch (e: OutOfMemoryError) {
          // One enormous image should not take the app down with it.
          throw UnreadableImageException(id, e)
        }
      }
    }

    AsyncFunction("copyToFile") Coroutine { id: String, destination: String ->
      withContext(Dispatchers.IO) {
        val uri = uriOf(id)
        val path = requireNotNull(Uri.parse(destination).path) { "destination must be a file URI" }
        try {
          val input = context.contentResolver.openInputStream(uri) ?: throw ImageGoneException(id)
          input.use { from -> File(path).outputStream().use { to -> from.copyTo(to) } }
        } catch (e: FileNotFoundException) {
          throw ImageGoneException(id)
        }
        context.contentResolver.getType(uri) ?: "image/png"
      }
    }

    AsyncFunction("setLightClock") { on: Boolean ->
      appContext.currentActivity?.window?.let {
        WindowCompat.getInsetsController(it, it.decorView).isAppearanceLightStatusBars = !on
      }
    }.runOnQueue(Queues.MAIN)

    OnDestroy { reader.close() }
  }

  private fun uriOf(id: String): Uri =
    ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id.toLong())
}
