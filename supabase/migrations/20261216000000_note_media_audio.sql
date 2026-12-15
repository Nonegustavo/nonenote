-- Recordings in NoneNote's notes (audio with what was said written down), in the same private bucket as
-- the pictures: the bucket now also takes audio files (.m4a from the Android app, .webm/.ogg from a
-- browser, .wav when a phone has no AAC encoder), and up to 25 MB, a little over an hour of speech.
-- Safe to run again.

update storage.buckets
set file_size_limit = 26214400,
    allowed_mime_types = array[
      'image/webp', 'image/jpeg', 'image/png',
      'audio/mp4', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav'
    ]
where id = 'note-media';
