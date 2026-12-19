package com.puzzleplatform.player.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.max

/**
 * Turns an album image (a content:// Uri from the system photo picker) into the
 * base64 JPEG the OCR parser expects.
 *
 * Phone photos are often 10+ MP; sending them whole both risks the Function
 * URL's ~6 MB request cap and slows OCR for no accuracy gain on an ordinary
 * board. By default we downscale the longest side to [MAX_DIMENSION] and
 * re-encode JPEG at [JPEG_QUALITY], which keeps grid lines and printed digits
 * crisp while cutting payload size.
 *
 * A giant board (dozens of cells a side) gets too few pixels a cell at that
 * size, so the admin can ask for the original size instead: the photo keeps its
 * resolution (decoded no larger than [ORIGINAL_MAX_DIMENSION], for memory) and
 * only steps down while the upload would be over [MAX_UPLOAD_CHARS].
 */
object ImageInput {

    private const val MAX_DIMENSION = 2000
    private const val ORIGINAL_MAX_DIMENSION = 4096
    private const val JPEG_QUALITY = 85
    // Base64 characters, under the Function URL's ~6 MB request cap with room
    // for the rest of the JSON body.
    private const val MAX_UPLOAD_CHARS = 4_500_000
    private const val STEP_DOWN = 0.8f

    /**
     * Decode, downscale, re-encode, and base64-encode [uri]. With [originalSize]
     * the image keeps its resolution as far as the upload cap allows.
     *
     * @throws IllegalArgumentException if the Uri can't be opened or decoded.
     */
    fun toBase64Jpeg(context: Context, uri: Uri, originalSize: Boolean = false): String {
        var limit = if (originalSize) ORIGINAL_MAX_DIMENSION else MAX_DIMENSION
        val bitmap = decodeDownsampled(context, uri, limit)
            ?: throw IllegalArgumentException("Could not read the selected image")
        try {
            while (true) {
                val scaled = scaleToMax(bitmap, limit)
                val encoded = try {
                    encode(scaled)
                } finally {
                    if (scaled !== bitmap) scaled.recycle()
                }
                if (encoded.length <= MAX_UPLOAD_CHARS || limit <= MAX_DIMENSION) return encoded
                limit = max(MAX_DIMENSION, (minOf(limit, longest(bitmap)) * STEP_DOWN).toInt())
            }
        } finally {
            bitmap.recycle()
        }
    }

    private fun encode(bitmap: Bitmap): String {
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out)
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    private fun longest(bitmap: Bitmap): Int = max(bitmap.width, bitmap.height)

    /**
     * Decode with an inSampleSize that gets us near [limit] without loading the
     * full-resolution bitmap into memory first (a bounds-only pass reads the
     * dimensions, then we pick a power-of-two subsample).
     */
    private fun decodeDownsampled(context: Context, uri: Uri, limit: Int): Bitmap? {
        val resolver = context.contentResolver

        // Bounds-only pass: inJustDecodeBounds makes decodeStream return null by
        // design (it only fills bounds.outWidth/outHeight), so guard the *stream*,
        // not the decode result — otherwise this throws on every successful open.
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        (resolver.openInputStream(uri)
            ?: throw IllegalArgumentException("Could not open the selected image"))
            .use { BitmapFactory.decodeStream(it, null, bounds) }

        val longest = max(bounds.outWidth, bounds.outHeight)
        if (longest <= 0) return null

        var sample = 1
        while (longest / (sample * 2) >= limit) sample *= 2

        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        return resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
    }

    /** Exactly scale [bitmap] so its longest side is [limit] (down only). */
    private fun scaleToMax(bitmap: Bitmap, limit: Int): Bitmap {
        val longest = longest(bitmap)
        if (longest <= limit) return bitmap
        val ratio = limit.toFloat() / longest
        val w = (bitmap.width * ratio).toInt().coerceAtLeast(1)
        val h = (bitmap.height * ratio).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, w, h, true)
    }
}
