const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');
const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB || 100);

export function getSessionId() {
  let sid = localStorage.getItem('andaaz_session_id');
  if (!sid) {
    sid = 'sess-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('andaaz_session_id', sid);
  }
  return sid;
}

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

async function apiFetch(path, options = {}) {
  const headers = {
    'X-Session-Id': getSessionId(),
    ...(options.headers || {}),
  };
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const resp = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await resp.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!resp.ok) {
    const errMsg = data?.error?.message || data?.message || `Request failed (${resp.status})`;
    const err = new Error(errMsg);
    err.code = data?.error?.code || 'API_ERROR';
    err.status = resp.status;
    throw err;
  }
  return data;
}

export function validateMediaFile(file) {
  if (!file) return 'No file selected.';
  const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
  const allowed = ['.mp4', '.mov', '.mp3', '.wav'];
  if (!allowed.includes(ext)) {
    return `Unsupported file format "${ext}". Please upload MP4, MOV, MP3, or WAV.`;
  }
  const maxBytes = MAX_UPLOAD_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    return `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB, which exceeds the ${MAX_UPLOAD_MB} MB limit.`;
  }
  return null;
}

export async function getUploadUrl(file) {
  return apiFetch('/upload-url', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      size_bytes: file.size,
      content_type: file.type || undefined,
    }),
  });
}

export function uploadToPresignedUrl(uploadUrl, file, contentType, onProgress) {
  const targetUrl = uploadUrl.startsWith('http') ? uploadUrl : `${API_BASE}${uploadUrl}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', targetUrl, true);
    if (contentType) {
      xhr.setRequestHeader('Content-Type', contentType);
    }
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading media.'));
    xhr.send(file);
  });
}

export async function startPipeline(jobId) {
  return apiFetch(`/jobs/${encodeURIComponent(jobId)}/start`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function getJobStatus(jobId) {
  return apiFetch(`/jobs/${encodeURIComponent(jobId)}/status`);
}

export async function getRecipe(recipeId) {
  return apiFetch(`/recipes/${encodeURIComponent(recipeId)}`);
}

export async function updateRecipe(recipeId, recipe, meta = {}) {
  return apiFetch(`/recipes/${encodeURIComponent(recipeId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ recipe, ...meta }),
  });
}

export async function listRecipes() {
  return apiFetch('/recipes');
}

export async function clarifyRecipe(recipeId, answers) {
  return apiFetch(`/recipes/${encodeURIComponent(recipeId)}/clarify`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
}

export async function translateRecipe(recipeId, targetLang = 'hi') {
  return apiFetch(`/recipes/${encodeURIComponent(recipeId)}/translate`, {
    method: 'POST',
    body: JSON.stringify({ target_lang: targetLang }),
  });
}
