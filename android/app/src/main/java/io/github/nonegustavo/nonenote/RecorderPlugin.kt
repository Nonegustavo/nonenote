package io.github.nonegustavo.nonenote

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * Records audio for a note and writes down what was said (src/features/notes/RecordTool.tsx).
 *
 * One owner of the microphone: the app reads it itself and hands the same sound to the file and, on
 * Android 13 or newer, to Android's speech recognizer (through a pipe), because two readers of the
 * microphone at once don't work. The sound becomes an .m4a file in the cache; the page reads it and
 * stores it with the note, then calls discard.
 */
@CapacitorPlugin(
    name = "Recorder",
    permissions = [Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO])],
)
class RecorderPlugin : Plugin() {
    private val rate = 16000
    private val main = Handler(Looper.getMainLooper())

    @Volatile private var running = false
    private var record: AudioRecord? = null
    private var reader: Thread? = null
    private var pcm: File? = null
    private var pipeOut: OutputStream? = null
    private var recognizer: SpeechRecognizer? = null
    private var recognized: CountDownLatch? = null
    private val transcript = StringBuilder()
    private var startedAt = 0L

    @PluginMethod
    fun available(call: PluginCall) {
        val result = JSObject()
        result.put("transcribes", Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isRecognitionAvailable(context))
        call.resolve(result)
    }

    @PluginMethod
    fun start(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphoneAnswered")
            return
        }
        begin(call)
    }

    @PermissionCallback
    private fun microphoneAnswered(call: PluginCall) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) begin(call)
        else call.reject("Sem permissão para o microfone.", "denied")
    }

    @SuppressLint("MissingPermission")
    private fun begin(call: PluginCall) {
        if (running) {
            call.reject("Já está gravando.")
            return
        }
        val size = maxOf(AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), rate)
        val recorder = try {
            AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size)
        } catch (error: Exception) {
            call.reject("Não deu para usar o microfone.", error)
            return
        }
        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder.release()
            call.reject("Não deu para usar o microfone.")
            return
        }
        val file = File(context.cacheDir, "recording-${System.currentTimeMillis()}.pcm")
        transcript.setLength(0)
        record = recorder
        pcm = file
        pipeOut = if (call.getBoolean("transcribe", true) == true) listen(call.getString("language")) else null
        recorder.startRecording()
        running = true
        startedAt = System.currentTimeMillis()
        reader = thread(name = "nonenote-recorder") {
            val buffer = ByteArray(size)
            FileOutputStream(file).use { out ->
                while (running) {
                    val read = recorder.read(buffer, 0, buffer.size)
                    if (read <= 0) continue
                    out.write(buffer, 0, read)
                    try {
                        pipeOut?.write(buffer, 0, read)
                    } catch (_: Exception) {
                        // The recognizer stopped listening; the recording goes on.
                        pipeOut = null
                    }
                }
            }
        }
        call.resolve()
    }

    /** Android's speech recognizer, listening to the pipe for as long as it stays open (Android 13+). */
    private fun listen(language: String?): OutputStream? {
        if (Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isRecognitionAvailable(context)) return null
        return try {
            val pipe = ParcelFileDescriptor.createPipe()
            val latch = CountDownLatch(1)
            recognized = latch
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, language ?: Locale.getDefault().toLanguageTag())
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0])
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, rate)
                putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
            }
            main.post {
                try {
                    val speech = SpeechRecognizer.createSpeechRecognizer(context)
                    recognizer = speech
                    speech.setRecognitionListener(Listener(latch))
                    speech.startListening(intent)
                } catch (_: Exception) {
                    latch.countDown()
                }
            }
            ParcelFileDescriptor.AutoCloseOutputStream(pipe[1])
        } catch (_: Exception) {
            null
        }
    }

    /** What was said so far, for the page to show while recording. */
    private fun emitTranscript(text: String) {
        val data = JSObject()
        data.put("text", text)
        notifyListeners("transcript", data)
    }

    private inner class Listener(private val latch: CountDownLatch) : RecognitionListener {
        private fun best(results: Bundle?): String? =
            results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }

        private fun add(results: Bundle?) {
            val text = best(results) ?: return
            synchronized(transcript) {
                if (transcript.isNotEmpty()) transcript.append(' ')
                transcript.append(text)
            }
        }

        override fun onSegmentResults(segmentResults: Bundle) {
            add(segmentResults)
            emitTranscript(synchronized(transcript) { transcript.toString() })
        }

        override fun onPartialResults(partialResults: Bundle?) {
            val partial = best(partialResults) ?: return
            val done = synchronized(transcript) { transcript.toString() }
            emitTranscript(if (done.isEmpty()) partial else "$done $partial")
        }

        override fun onResults(results: Bundle?) {
            add(results)
            latch.countDown()
        }

        override fun onEndOfSegmentedSession() = latch.countDown()
        override fun onError(error: Int) = latch.countDown()
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(eventType: Int, params: Bundle?) {}
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        if (!running) {
            call.reject("Não está gravando.")
            return
        }
        thread(name = "nonenote-recorder-stop") {
            val duration = System.currentTimeMillis() - startedAt
            val file = finish()
            // The end of the pipe tells the recognizer the sound is over; it sends what it still has.
            recognized?.await(6, TimeUnit.SECONDS)
            main.post { releaseRecognizer() }
            val text = synchronized(transcript) { transcript.toString() }
            if (file == null || file.length() == 0L) {
                file?.delete()
                call.reject("Nada foi gravado.")
                return@thread
            }
            val (out, mime) = try {
                val m4a = File(file.path.removeSuffix(".pcm") + ".m4a")
                encodeAac(file, m4a)
                m4a to "audio/mp4"
            } catch (_: Exception) {
                val wav = File(file.path.removeSuffix(".pcm") + ".wav")
                writeWav(file, wav)
                wav to "audio/wav"
            }
            file.delete()
            val result = JSObject()
            result.put("path", out.absolutePath)
            result.put("mime", mime)
            result.put("duration", duration)
            result.put("transcript", text)
            call.resolve(result)
        }
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        thread(name = "nonenote-recorder-cancel") {
            finish()?.delete()
            main.post { releaseRecognizer() }
            call.resolve()
        }
    }

    /** Deletes a recording the page has already stored. Only files this plugin made, in the cache. */
    @PluginMethod
    fun discard(call: PluginCall) {
        val path = call.getString("path")
        val file = path?.let { File(it) }
        if (file != null && file.parentFile?.canonicalPath == context.cacheDir.canonicalPath && file.name.startsWith("recording-")) file.delete()
        call.resolve()
    }

    /** Stops the microphone and closes the pipe; the raw sound file, if there was a recording. */
    private fun finish(): File? {
        running = false
        reader?.join(2000)
        reader = null
        try {
            record?.stop()
        } catch (_: Exception) {
        }
        record?.release()
        record = null
        try {
            pipeOut?.close()
        } catch (_: Exception) {
        }
        pipeOut = null
        val file = pcm
        pcm = null
        return file
    }

    private fun releaseRecognizer() {
        recognizer?.destroy()
        recognizer = null
        recognized = null
    }

    override fun handleOnDestroy() {
        finish()?.delete()
        releaseRecognizer()
    }

    /** 16 kHz mono PCM → AAC in an .m4a (MPEG-4) file. */
    private fun encodeAac(input: File, output: File) {
        val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, 1).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, 48000)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
        }
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        val muxer = MediaMuxer(output.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        var track = -1
        var muxing = false
        try {
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            codec.start()
            val info = MediaCodec.BufferInfo()
            val chunk = ByteArray(4096)
            var bytesIn = 0L
            var inputDone = false
            var outputDone = false
            FileInputStream(input).use { source ->
                while (!outputDone) {
                    if (!inputDone) {
                        val index = codec.dequeueInputBuffer(10_000)
                        if (index >= 0) {
                            val buffer = codec.getInputBuffer(index)!!
                            buffer.clear()
                            val read = source.read(chunk, 0, minOf(chunk.size, buffer.remaining()))
                            val time = bytesIn / 2 * 1_000_000L / rate
                            if (read <= 0) {
                                codec.queueInputBuffer(index, 0, 0, time, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                inputDone = true
                            } else {
                                buffer.put(chunk, 0, read)
                                codec.queueInputBuffer(index, 0, read, time, 0)
                                bytesIn += read
                            }
                        }
                    }
                    val out = codec.dequeueOutputBuffer(info, 10_000)
                    when {
                        out == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                            track = muxer.addTrack(codec.outputFormat)
                            muxer.start()
                            muxing = true
                        }
                        out >= 0 -> {
                            val buffer = codec.getOutputBuffer(out)!!
                            if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                            if (info.size > 0 && muxing) {
                                buffer.position(info.offset)
                                buffer.limit(info.offset + info.size)
                                muxer.writeSampleData(track, buffer, info)
                            }
                            codec.releaseOutputBuffer(out, false)
                            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                        }
                    }
                }
            }
        } finally {
            try {
                codec.stop()
            } catch (_: Exception) {
            }
            codec.release()
            try {
                if (muxing) muxer.stop()
            } catch (_: Exception) {
            }
            muxer.release()
        }
        if (!muxing) throw IllegalStateException("AAC sem saída")
    }

    /** The fallback when there's no AAC encoder: the same sound as a .wav. */
    private fun writeWav(input: File, output: File) {
        val length = input.length()
        RandomAccessFile(output, "rw").use { out ->
            out.setLength(0)
            fun int(value: Int) = out.write(byteArrayOf(value.toByte(), (value shr 8).toByte(), (value shr 16).toByte(), (value shr 24).toByte()))
            fun short(value: Int) = out.write(byteArrayOf(value.toByte(), (value shr 8).toByte()))
            out.writeBytes("RIFF"); int((36 + length).toInt()); out.writeBytes("WAVE")
            out.writeBytes("fmt "); int(16); short(1); short(1); int(rate); int(rate * 2); short(2); short(16)
            out.writeBytes("data"); int(length.toInt())
            FileInputStream(input).use { it.copyTo(FileOutputStream(out.fd)) }
        }
    }
}
