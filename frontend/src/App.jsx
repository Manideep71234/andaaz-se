import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Columns2, UtensilsCrossed } from 'lucide-react';
import {
  clarifyRecipe,
  getJobStatus,
  getRecipe,
  getUploadUrl,
  listRecipes,
  startPipeline,
  translateRecipe,
  updateRecipe,
  uploadToPresignedUrl,
  validateMediaFile,
} from './api/client';
import Header from './components/Header';
import ErrorBanner from './components/ErrorBanner';
import UploadZone from './components/UploadZone';
import ProcessingStatus from './components/ProcessingStatus';
import RecipeCard from './components/RecipeCard';
import SideBySideView from './components/SideBySideView';
import ClarifyPrompt from './components/ClarifyPrompt';
import RecipeLibrary from './components/RecipeLibrary';
import AwsPipelineFooter from './components/AwsPipelineFooter';

const FALLBACK_SAMPLE = {
  recipe_id: 'sample-gajar-halwa',
  title: "Dadi's Winter Gajar ka Halwa",
  title_hi: 'दादी का सर्दियों वाला गाजर का हलवा',
  source_type: 'video',
  transcript:
    'Sardiyon mein laal gajar aa gayi hain, toh aaj hum bana rahe hain ghar ka gajar ka halwa. Kadhai mein pehle thoda sa ghee daal do, lagbhag do-teen chammach. Ek kilo laal gajar daal do aur bhoono jab tak khushboo na aane lage. Andaaz se doodh daal do, aadha liter ke aas-paas. Jab doodh aadha reh jaaye, tab itna sa chini daalo, mutthi bhar khoya, aur ek chutki elaichi powder.',
  recipe: {
    title: "Dadi's Winter Gajar ka Halwa",
    servings: 4,
    prep_time_min: 15,
    cook_time_min: 40,
    ingredients: [
      {
        name: 'Red carrots (laal gajar), grated',
        original_phrase: 'ek kilo laal gajar',
        quantity: 1,
        unit: 'kg',
        grams_estimate: 1000,
        confidence: 'high',
        note: 'Winter red carrots.',
      },
      {
        name: 'Desi ghee',
        original_phrase: 'thoda sa ghee, lagbhag do-teen chammach',
        quantity: 2.5,
        unit: 'tbsp',
        grams_estimate: 38,
        confidence: 'medium',
        note: 'Estimated 2–3 tablespoons.',
      },
      {
        name: 'Full-cream milk (doodh)',
        original_phrase: 'andaaz se doodh, aadha liter ke aas-paas',
        quantity: 500,
        unit: 'ml',
        grams_estimate: 515,
        confidence: 'medium',
        note: 'Approximate half-liter.',
      },
      {
        name: 'Sugar (chini)',
        original_phrase: 'itna sa chini',
        quantity: 0.65,
        unit: 'cup',
        grams_estimate: 130,
        confidence: 'low',
        note: 'Adjust to carrot sweetness.',
      },
      {
        name: 'Khoya (mawa), crumbled',
        original_phrase: 'mutthi bhar khoya',
        quantity: 80,
        unit: 'g',
        grams_estimate: 80,
        confidence: 'low',
        note: 'One handful.',
      },
    ],
    steps: [
      {
        n: 1,
        instruction: 'Heat desi ghee in a heavy kadhai and sauté grated red carrots until fragrant.',
        duration_min: 14,
        visual_cue: 'Carrots turn deep glossy orange-red',
      },
      {
        n: 2,
        instruction: 'Simmer with milk until reduced by half, then fold in sugar, khoya, and cardamom.',
        duration_min: 26,
        visual_cue: 'Halwa leaves the sides of the kadhai',
      },
    ],
    tips: ['Use seasonal red winter carrots for natural sweetness.'],
  },
  frames: [],
  clarify_candidates: [
    {
      name: 'Sugar (chini)',
      original_phrase: 'itna sa chini',
      quantity: 0.65,
      unit: 'cup',
      confidence: 'low',
    },
  ],
};

export default function App() {
  const [view, setView] = useState('upload'); // 'upload' | 'processing' | 'recipe' | 'library'
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState(null);

  const [jobState, setJobState] = useState({ jobId: null, status: 'UPLOADED', sourceType: 'video', llmProvider: null });
  const [activeRecord, setActiveRecord] = useState(null);
  const [recipeTab, setRecipeTab] = useState('both'); // 'both' | 'card' | 'sidebyside'

  const [saving, setSaving] = useState(false);
  const [clarifying, setClarifying] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [recipeLang, setRecipeLang] = useState('en');
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [libraryItems, setLibraryItems] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);

  const pollTimerRef = useRef(null);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('recipe');
    if (sharedId) {
      openRecipeById(sharedId);
    }
    return () => stopPolling();
  }, []);

  const openRecipeById = async (recipeId) => {
    setError('');
    setRecipeLoading(true);
    try {
      const rec = await getRecipe(recipeId);
      setActiveRecord(rec);
      setRecipeLang('en');
      setView('recipe');
    } catch (err) {
      if (recipeId === 'sample-gajar-halwa') {
        setActiveRecord(FALLBACK_SAMPLE);
        setRecipeLang('en');
        setView('recipe');
      } else {
        setError(err.message || 'Could not load recipe.');
      }
    } finally {
      setRecipeLoading(false);
    }
  };

  const handleNavigate = async (nextView) => {
    setError('');
    stopPolling();
    setView(nextView);
    if (nextView === 'library') {
      setLibraryLoading(true);
      try {
        const res = await listRecipes();
        setLibraryItems(res.recipes || []);
      } catch (err) {
        setError(err.message || 'Could not load recipe library.');
      } finally {
        setLibraryLoading(false);
      }
    }
  };

  const handleTrySample = async () => {
    setError('');
    stopPolling();
    await openRecipeById('sample-gajar-halwa');
  };

  const startStatusPolling = (jobId, sourceType) => {
    stopPolling();
    pollTimerRef.current = setInterval(async () => {
      try {
        const st = await getJobStatus(jobId);
        setJobState({
          jobId,
          status: st.status,
          sourceType: st.source_type || sourceType,
          llmProvider: st.llm_provider || null,
        });
        if (st.status === 'DONE' && st.recipe_id) {
          stopPolling();
          await openRecipeById(st.recipe_id);
        } else if (st.status === 'FAILED') {
          stopPolling();
          setError(st.error_message || 'Processing failed. Please try another clip.');
        }
      } catch (err) {
        stopPolling();
        setError(err.message || 'Lost connection while checking job status.');
      }
    }, 2000);
  };

  const handleFileSelected = async (file) => {
    const validationErr = validateMediaFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setSelectedFile(file);
    setUploading(true);
    setUploadProgress(0);

    try {
      const { job_id, upload_url, content_type, source_type } = await getUploadUrl(file);
      await uploadToPresignedUrl(upload_url, file, content_type, setUploadProgress);
      setUploading(false);
      setJobState({ jobId: job_id, status: 'UPLOADED', sourceType: source_type });
      setView('processing');
      await startPipeline(job_id);
      startStatusPolling(job_id, source_type);
    } catch (err) {
      setUploading(false);
      setError(err.message || 'Upload failed. Please check your connection and try again.');
    }
  };

  const handleSaveRecipe = async (updatedRecipe, meta = {}) => {
    if (!activeRecord?.recipe_id) return;
    setSaving(true);
    setError('');
    try {
      const saved = await updateRecipe(activeRecord.recipe_id, updatedRecipe, meta);
      setActiveRecord(saved);
    } catch (err) {
      setError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleClarify = async (answers) => {
    if (!activeRecord?.recipe_id) return;
    setClarifying(true);
    setError('');
    try {
      const updated = await clarifyRecipe(activeRecord.recipe_id, answers);
      setActiveRecord(updated);
    } catch (err) {
      setError(err.message || 'Failed to apply clarification.');
    } finally {
      setClarifying(false);
    }
  };

  const handleTranslate = async (targetLang) => {
    if (!activeRecord?.recipe_id) return;
    setTranslating(true);
    setError('');
    try {
      const res = await translateRecipe(activeRecord.recipe_id, targetLang);
      setActiveRecord((prev) => ({
        ...prev,
        translations: { ...(prev?.translations || {}), [targetLang]: res.recipe },
      }));
    } catch (err) {
      setError(err.message || 'Translation failed.');
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#fffaf3] text-[#292524]">
      <Header activeView={view} onNavigate={handleNavigate} onTrySample={handleTrySample} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <ErrorBanner
          message={error}
          onDismiss={() => setError('')}
          onRetry={view === 'processing' ? () => handleNavigate('upload') : undefined}
        />

        {recipeLoading && (
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="h-32 animate-pulse rounded-2xl border border-amber-200 bg-white" />
            <div className="h-64 animate-pulse rounded-2xl border border-amber-200 bg-white" />
          </div>
        )}

        {!recipeLoading && view === 'upload' && (
          <UploadZone
            onFileSelected={handleFileSelected}
            onTrySample={handleTrySample}
            uploading={uploading}
            progress={uploadProgress}
            selectedFile={selectedFile}
          />
        )}

        {view === 'processing' && (
          <ProcessingStatus
            status={jobState.status}
            sourceType={jobState.sourceType}
            filename={selectedFile?.name}
            llmProvider={jobState.llmProvider}
          />
        )}

        {view === 'library' && (
          <RecipeLibrary
            recipes={libraryItems}
            loading={libraryLoading}
            onSelectRecipe={openRecipeById}
            onBackToUpload={() => handleNavigate('upload')}
          />
        )}

        {view === 'recipe' && activeRecord && (
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleNavigate('upload')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-[#c2410c]"
              >
                <ArrowLeft className="h-4 w-4" /> New Recording
              </button>

              <div className="inline-flex rounded-xl border border-amber-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setRecipeTab('both')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    recipeTab === 'both'
                      ? 'bg-[#c2410c] text-white'
                      : 'text-stone-600 hover:text-[#292524]'
                  }`}
                >
                  Full View
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeTab('sidebyside')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    recipeTab === 'sidebyside'
                      ? 'bg-[#c2410c] text-white'
                      : 'text-stone-600 hover:text-[#292524]'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" /> What she said
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeTab('card')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    recipeTab === 'card'
                      ? 'bg-[#c2410c] text-white'
                      : 'text-stone-600 hover:text-[#292524]'
                  }`}
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" /> Recipe Card
                </button>
              </div>
            </div>

            <ClarifyPrompt
              candidates={activeRecord.clarify_candidates}
              onClarify={handleClarify}
              loading={clarifying}
            />

            {(recipeTab === 'both' || recipeTab === 'sidebyside') && (
              <SideBySideView
                transcript={activeRecord.transcript}
                ingredients={activeRecord.recipe?.ingredients}
                lang={recipeLang}
              />
            )}

            {(recipeTab === 'both' || recipeTab === 'card') && (
              <RecipeCard
                record={activeRecord}
                onSaveRecipe={handleSaveRecipe}
                saving={saving}
                onTranslate={handleTranslate}
                translating={translating}
                lang={recipeLang}
                onLangChange={setRecipeLang}
              />
            )}
          </div>
        )}
      </main>

      <AwsPipelineFooter />
    </div>
  );
}
