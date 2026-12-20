import React from 'react';
import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';

function formatStructuringDesc(llmProvider) {
  if (llmProvider === 'bedrock') {
    return 'AI structuring (Amazon Bedrock) decoding "andaaz" into JSON';
  }
  if (llmProvider === 'mock') {
    return 'AI structuring (Mock mode; Bedrock primary) decoding "andaaz" into JSON';
  }
  return 'AI structuring (Gemini; Bedrock primary) decoding "andaaz" into JSON';
}

const ORDER = ['UPLOADED', 'TRANSCRIBING', 'EXTRACTING_FRAMES', 'STRUCTURING', 'DONE'];

export default function ProcessingStatus({ status, sourceType, filename, llmProvider }) {
  const isAudio = sourceType === 'audio';
  const steps = [
    { key: 'UPLOADED', label: 'Uploaded', desc: 'Media stored securely in S3' },
    { key: 'TRANSCRIBING', label: 'Transcribing', desc: 'Amazon Transcribe (hi-IN + culinary vocab)' },
    { key: 'EXTRACTING_FRAMES', label: 'Extracting frames', desc: 'Sampling key cooking moments' },
    { key: 'STRUCTURING', label: 'Structuring', desc: formatStructuringDesc(llmProvider) },
    { key: 'DONE', label: 'Done', desc: 'Your structured recipe is ready' },
  ];
  const visibleSteps = isAudio ? steps.filter((s) => s.key !== 'EXTRACTING_FRAMES') : steps;
  const currentIdx = ORDER.indexOf(status);
  const isFailed = status === 'FAILED';

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#292524]">
            {isFailed ? 'Processing paused' : 'Cooking up your recipe…'}
          </h2>
          {filename && <p className="mt-1 text-xs text-stone-500">File: {filename}</p>}
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-[#9a3412]">
          {status || 'UPLOADED'}
        </span>
      </div>

      <ol className="space-y-4">
        {visibleSteps.map((step) => {
          const stepIdx = ORDER.indexOf(step.key);
          const isDone = !isFailed && (status === 'DONE' || currentIdx > stepIdx);
          const isActive = !isFailed && status !== 'DONE' && currentIdx === stepIdx;

          return (
            <li
              key={step.key}
              className={`flex items-start gap-3 rounded-xl border p-3.5 transition ${
                isActive
                  ? 'border-amber-400 bg-amber-50/70'
                  : isDone
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-stone-200 bg-stone-50/50'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isDone ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : isActive ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#c2410c]" />
                ) : isFailed && currentIdx === stepIdx ? (
                  <XCircle className="h-5 w-5 text-red-600" />
                ) : (
                  <Circle className="h-5 w-5 text-stone-300" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#292524]">{step.label}</p>
                <p className="text-xs text-stone-600">{step.desc}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
