package io.github.nonegustavo.nonenote

import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.core.content.IntentCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import kotlin.concurrent.thread

/**
 * What another app sent to NoneNote through Android's Compartilhar (a text, a link, photos): it reaches
 * the page as a "shared" event (src/features/notes/receive.ts), which makes a note of it. Photos are
 * copied to the cache first, because the other app's permission to read them ends with this intent.
 */
@CapacitorPlugin(name = "ShareIn")
class ShareInPlugin : Plugin() {
    override fun load() {
        receive(activity.intent)
    }

    override fun handleOnNewIntent(intent: Intent) {
        receive(intent)
    }

    private fun receive(intent: Intent?) {
        if (intent == null) return
        val action = intent.action
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
        val streams: List<Uri> = if (action == Intent.ACTION_SEND_MULTIPLE) {
            IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
        } else {
            listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
        }
        // Handled once: coming back to the app (or a reload) doesn't make a second note.
        intent.action = Intent.ACTION_MAIN
        thread(name = "nonenote-share-in") {
            val files = JSArray()
            val folder = File(context.cacheDir, "shared-in").apply { mkdirs() }
            streams.forEachIndexed { index, uri ->
                try {
                    val mime = context.contentResolver.getType(uri) ?: intent.type ?: "application/octet-stream"
                    if (!mime.startsWith("image/")) return@forEachIndexed
                    val extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: "jpg"
                    val file = File(folder, "${System.currentTimeMillis()}-$index.$extension")
                    context.contentResolver.openInputStream(uri)?.use { input -> file.outputStream().use { input.copyTo(it) } } ?: return@forEachIndexed
                    files.put(JSObject().put("path", file.absolutePath).put("mime", mime).put("name", nameOf(uri) ?: file.name))
                } catch (_: Exception) {
                    // A photo that can't be read is left out; the rest still arrives.
                }
            }
            if (text.isNullOrBlank() && subject.isNullOrBlank() && files.length() == 0) return@thread
            val shared = JSObject()
            shared.put("text", text ?: "")
            shared.put("subject", subject ?: "")
            shared.put("files", files)
            // Kept until the page listens, when the app was opened by the share.
            notifyListeners("shared", shared, true)
        }
    }

    private fun nameOf(uri: Uri): String? = try {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    } catch (_: Exception) {
        null
    }

    /** Deletes a received photo the page has already stored. Only files in the cache's shared-in folder. */
    @PluginMethod
    fun discard(call: PluginCall) {
        val file = call.getString("path")?.let { File(it) }
        val folder = File(context.cacheDir, "shared-in")
        if (file != null && file.parentFile?.canonicalPath == folder.canonicalPath) file.delete()
        call.resolve()
    }
}
