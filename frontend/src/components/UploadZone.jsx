import React, { useRef, useState } from 'react';
import { UploadCloud, FileVideo, FileAudio, Sparkles } from 'lucide-react';

export default function UploadZone({ onFileSelected, onTrySample, uploading, progress, selectedFile }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (uploading) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleChange = (e) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <section className="mx-auto max-w-3xl">
      <div className="mb-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-[#9a3412]">
          Winter Hacks · Hindi &amp; Hinglish Recipe AI
        </span>
        <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#292524] sm:text-4xl">
          &ldquo;Thoda ghee, itna sa chini&rdquo; — decoded.
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-stone-600 sm:text-base">
          Upload a cooking clip or voice note in Hindi or Hinglish. Andaaz Se transcribes,
          inspects video cues, and turns intuition into measured ingredients with confidence flags.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition sm:p-12 ${
          dragOver
            ? 'border-[#c2410c] bg-amber-50/90'
            : 'border-amber-300/90 bg-white/90 hover:border-[#c2410c] hover:bg-amber-50/40'
        } ${uploading ? 'pointer-events-none opacity-85' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".mp4,.mov,.mp3,.wav,video/mp4,video/quicktime,audio/mpeg,audio/wav"
          className="hidden"
          onChange={handleChange}
        />

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-[#c2410c]">
          <UploadCloud className="h-7 w-7" />
        </div>

        <p className="mt-4 text-base font-semibold text-[#292524]">
          {uploading
            ? `Uploading ${selectedFile?.name || 'media'}... ${progress}%`
            : 'Drop a cooking video or voice note here, or click to browse'}
        </p>
        <p className="mt-1.5 text-xs text-stone-500 sm:text-sm">
          Supports MP4, MOV, MP3, WAV · Up to 100 MB
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1">
            <FileVideo className="h-3.5 w-3.5 text-[#c2410c]" /> Video + visual cues
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1">
            <FileAudio className="h-3.5 w-3.5 text-[#d97706]" /> Audio-only supported
          </span>
        </div>

        {uploading && (
          <div className="mx-auto mt-6 max-w-md">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#c2410c] to-[#d97706] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <span className="text-xs text-stone-500">Want to see it in action right away?</span>
        <button
          type="button"
          onClick={onTrySample}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#c2410c] to-[#d97706] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-105"
        >
          <Sparkles className="h-4 w-4" />
          Try Sample: Dadi&apos;s Winter Gajar ka Halwa
        </button>
      </div>
    </section>
  );
}
