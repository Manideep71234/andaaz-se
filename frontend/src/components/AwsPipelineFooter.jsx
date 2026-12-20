import React, { useState } from 'react';
import { Cloud, ChevronDown, ChevronUp, Database, Cpu, Mic, HardDrive, Workflow } from 'lucide-react';

const NODES = [
  { icon: HardDrive, name: 'Amazon S3', role: 'Presigned media & frames' },
  { icon: Mic, name: 'Amazon Transcribe', role: 'hi-IN + culinary vocab' },
  { icon: Workflow, name: 'EventBridge & Lambda', role: 'Async orchestration' },
  { icon: Cpu, name: 'AI Structuring', role: 'Gemini Flash (Bedrock primary) + Nutrition' },
  { icon: Database, name: 'Amazon DynamoDB', role: 'Recipes, cookbook & translations' },
];

export default function AwsPipelineFooter() {
  const [expanded, setExpanded] = useState(false);

  return (
    <footer className="no-print mt-14 border-t border-amber-200/80 bg-[#fff5e6]/70">
      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-stone-700 sm:text-sm">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-[#c2410c]">
              <Cloud className="h-4 w-4" />
            </span>
            <span>
              <strong className="font-semibold text-[#292524]">Powered by AWS</strong>
              <span className="hidden text-stone-600 sm:inline">
                {' '}
                · S3 → Transcribe → EventBridge → Lambda → Bedrock → DynamoDB
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#9a3412] transition hover:bg-amber-50"
          >
            <span>{expanded ? 'Hide architecture' : 'Where AWS fits'}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {expanded && (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-5">
            {NODES.map((node, i) => {
              const Icon = node.icon;
              return (
                <div
                  key={node.name}
                  className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-white p-3 shadow-2xs"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-[#c2410c]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#292524]">
                      {i + 1}. {node.name}
                    </p>
                    <p className="text-[11px] leading-snug text-stone-600">{node.role}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </footer>
  );
}
