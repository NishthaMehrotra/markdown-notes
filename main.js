// Load environment variables from .env file
require('dotenv').config();

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      // For security you might enable preload and disable nodeIntegration
      nodeIntegration: true,
      contextIsolation: false,
    },
  });

  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, 'dist/index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Helper: list available models for your API key
async function listAvailableModels(GEMINI_API_KEY) {
  try {
    const res = await axios.get(
      'https://generativelanguage.googleapis.com/v1beta/models',
      {
        params: { key: GEMINI_API_KEY } ,
        headers: { 'Content-Type': 'application/json' }
      }
    );

    const models = (res.data.models || []).map(m => {
      return (m.name || '').replace(/^models\//, '');
    }).filter(Boolean);

    console.log('ListModels returned', models);
    return models;
  } catch (err) {
    console.error('ListModels failed:', err?.response?.data || err?.message);
    return [];
  }
}

// Helper function to try multiple model names
async function callGeminiAPI(prompt, GEMINI_API_KEY, config = {}) {
  // preferred list – update if you need
  const preferred = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite'
  ];

  let lastError = null;

  // Get models available to this key
  const available = await listAvailableModels(GEMINI_API_KEY);

  // Build candidate list: preferred ∩ available
  let candidates = preferred.filter(m => available.includes(m));
  if (candidates.length === 0) {
    // fallback if none of preferred are available
    candidates = available.slice(0, 3);
  }
  if (candidates.length === 0) {
    // final fallback hardcoded
    candidates = ['gemini-2.5-flash', 'gemini-2.5-pro'];
  }

  for (const modelName of candidates) {
    try {
      console.log(`Trying model: ${modelName}`);
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${GEMINI_API_KEY}`;

      const response = await axios.post(
        endpoint,
        {
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: {
            temperature: config.temperature ?? 0.7,
            maxOutputTokens: config.maxOutputTokens ?? 800,
            topK: config.topK ?? 40,
            topP: config.topP ?? 0.95,
          }
        },
        {
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      const result = response.data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      console.log(`✓ Success with model: ${modelName}`);
      return { success: true, result, modelUsed: modelName };

    } catch (err) {
      console.log(`✗ Failed with model ${modelName}:`, err?.response?.data?.error?.message || err?.message);
      lastError = err;
      continue;
    }
  }

  return {
    success: false,
    error: lastError?.response?.data?.error?.message || lastError?.message || 'All models failed'
  };
}

// Code Assistant handler
ipcMain.handle('code-assistant', async (event, { codeSnippet, action, language }) => {
  try {
    const prompt = `You are a helpful coding assistant. Language: ${language}\nAction: ${action}\nCode:\n${codeSnippet}\nResponse:`;
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) {
      return { success: false, error: 'Gemini API key not configured.' };
    }
    const fullPrompt = `You are a helpful coding assistant.\n\n${prompt}`;
    return await callGeminiAPI(fullPrompt, GEMINI_API_KEY, { temperature: 0.5, maxOutputTokens: 800 });
  } catch (err) {
    console.error('Code assistant error:', err?.response?.data || err?.message);
    return {
      success: false,
      error: err?.response?.data?.error?.message || err?.message || 'Request failed'
    };
  }
});

// Helper function for AI system prompts
function getSystemPrompt(action) {
  const prompts = {
    complete: 'You are a helpful writing assistant. Complete the user\'s text naturally and coherently. Only provide the completion, not the original text.',
    improve: 'You are a professional writing editor. Improve the user\'s text by making it clearer, more concise, and more engaging. Return only the improved version.',
    summarize: 'You are a text summarization expert. Summarize the user\'s text concisely while retaining key information.',
    expand: 'You are a creative writing assistant. Expand on the user\'s text with more details and elaboration.',
    rephrase: 'You are a writing assistant. Rephrase the user\'s text in a different way while maintaining the same meaning.',
    fix: 'You are a grammar and spelling expert. Fix any grammar, spelling, or punctuation errors in the user\'s text. Return only the corrected version.',
    bullets: 'You are a formatting assistant. Convert the user\'s text into clear, concise bullet points.',
    professional: 'You are a business writing expert. Rewrite the user\'s text in a professional, formal tone.',
    casual: 'You are a casual writing assistant. Rewrite the user\'s text in a friendly, conversational tone.'
  };
  return prompts[action] || prompts.improve;
}

// Grammar check handler using Gemini
ipcMain.handle('grammar-check', async (event, { text, language, autocorrect }) => {
  try {
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) {
      return { success: false, error: 'Gemini API key not configured.' };
    }

    console.log('Grammar check request:', { textLength: text.length, autocorrect });

    let systemPrompt = '';
    if (autocorrect) {
      systemPrompt = 'You are a grammar and spelling expert. Fix all grammar, spelling, and punctuation errors in the text. Return ONLY the corrected text, nothing else. Do not add explanations or comments.';
    } else {
      systemPrompt = 'You are a grammar checker. Analyze the text and identify grammar, spelling, and punctuation errors. For each error, provide: the problematic text, suggested correction, and a brief explanation. Format as: ERROR: [text] → SUGGESTION: [correction] - REASON: [explanation]. List all errors found.';
    }

    const fullPrompt = `${systemPrompt}\n\nText to check:\n${text}`;
    const response = await callGeminiAPI(fullPrompt, GEMINI_API_KEY, { temperature: 0.3, maxOutputTokens: 1000 });

    if (!response.success) {
      return response;
    }

    const result = response.result;
    console.log('Grammar check response received');

    if (autocorrect) {
      return { success: true, correctedText: result.trim() };
    } else {
      const lines = result.split('\n').filter(line => line.trim());
      const matches = lines.map((line, index) => {
        const errorMatch = line.match(/ERROR:\s*\[([^\]]+)\]/);
        const suggestionMatch = line.match(/SUGGESTION:\s*\[([^\]]+)\]/);
        const reasonMatch = line.match(/REASON:\s*(.+)/);

        return {
          offset: 0,
          length: errorMatch?.[1]?.length || 0,
          message: reasonMatch?.[1] || line,
          replacements: suggestionMatch?.[1] ? [{ value: suggestionMatch[1] }] : []
        };
      });

      return { success: true, matches };
    }

  } catch (err) {
    console.error('Grammar check error:', err?.response?.data || err?.message);
    return {
      success: false,
      error: err?.response?.data?.error?.message || err?.message || 'Grammar check failed'
    };
  }
});

// Gemini API handler (general text tasks)
ipcMain.handle('copilot-request', async (event, { prompt, action }) => {
  try {
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) {
      return { success: false, error: 'Gemini API key not configured.' };
    }

    console.log('Gemini request:', { action, promptLength: prompt.length });

    const systemPrompt = getSystemPrompt(action);
    const fullPrompt = `${systemPrompt}\n\nUser text:\n${prompt}`;

    return await callGeminiAPI(fullPrompt, GEMINI_API_KEY, { temperature: 0.7, maxOutputTokens: 800 });

  } catch (err) {
    console.error('Gemini API error:', err?.response?.data || err?.message || err);

    if (err?.response?.data?.error?.message?.includes('quota') ||
        err?.response?.data?.error?.message?.includes('RESOURCE_EXHAUSTED')) {
      return { success: false, error: 'You have exceeded your Gemini quota. Please check your usage or try again later.' };
    }

    if (err?.response?.status === 400 || err?.response?.status === 403) {
      return { success: false, error: 'Invalid Gemini API key. Please check your API key configuration.' };
    }

    return {
      success: false,
      error: err?.response?.data?.error?.message || err?.message || 'Request failed'
    };
  }
});

// Save file handler
ipcMain.handle('save-note', async (event, note) => {
  const { filePath } = await dialog.showSaveDialog({
    title: 'Save Note',
    defaultPath: path.join(app.getPath('documents'), `${note.title || 'Untitled'}.html`),
    filters: [
      { name: 'HTML Files', extensions: ['html'] },
      { name: 'Text Files', extensions: ['txt'] },
    ],
  });

  if (filePath) {
    try {
      fs.writeFileSync(filePath, note.content, 'utf-8');
      return { success: true, path: filePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  return { success: false };
});
