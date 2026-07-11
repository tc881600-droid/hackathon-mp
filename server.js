// ============================================
// MindBloom — Secure API Proxy Server
// Keeps API keys server-side, serves static files
// ============================================

import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Serve static files from project root
app.use(express.static(__dirname));

// ── Gemini Proxy ──────────────────────────────────────
app.post('/api/gemini/generate', async (req, res) => {
    try {
        const { prompt, options = {} } = req.body;
        const model = options.model || 'gemini-2.0-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

        const payload = {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: options.temperature ?? 0.6,
                maxOutputTokens: options.maxOutputTokens ?? 1024,
                topP: options.topP ?? 0.9,
                topK: options.topK ?? 40
            },
            safetySettings: [
                { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
                { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
                { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
                { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
            ]
        };

        if (options.systemInstruction) {
            payload.systemInstruction = { parts: [{ text: options.systemInstruction }] };
        }

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json({ error: data });
        }
        res.json(data);
    } catch (error) {
        console.error('[Proxy] Gemini error:', error.message);
        res.status(500).json({ error: 'Proxy error', message: error.message });
    }
});

// ── Groq Proxy ────────────────────────────────────────
app.post('/api/groq/chat', async (req, res) => {
    try {
        const { messages, options = {} } = req.body;
        const payload = {
            model: options.model || 'llama-3.3-70b-versatile',
            messages,
            temperature: options.temperature ?? 0.7,
            max_tokens: options.max_tokens ?? 1024,
            top_p: options.top_p ?? 0.9,
            stream: false
        };

        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json({ error: data });
        }
        res.json(data);
    } catch (error) {
        console.error('[Proxy] Groq error:', error.message);
        res.status(500).json({ error: 'Proxy error', message: error.message });
    }
});

// ── Groq Streaming Proxy ──────────────────────────────
app.post('/api/groq/chat/stream', async (req, res) => {
    try {
        const { messages, options = {} } = req.body;
        const payload = {
            model: options.model || 'llama-3.3-70b-versatile',
            messages,
            temperature: options.temperature ?? 0.7,
            max_tokens: options.max_tokens ?? 1024,
            top_p: options.top_p ?? 0.9,
            stream: true
        };

        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            return res.status(response.status).json({ error: errData });
        }

        // Stream response through to client
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        const pump = async () => {
            while (true) {
                const { done, value } = await reader.read();
                if (done) {
                    res.end();
                    break;
                }
                res.write(decoder.decode(value, { stream: true }));
            }
        };

        pump().catch(err => {
            console.error('[Proxy] Stream pipe error:', err.message);
            res.end();
        });

    } catch (error) {
        console.error('[Proxy] Groq stream error:', error.message);
        res.status(500).json({ error: 'Proxy error', message: error.message });
    }
});

// SPA fallback
app.get('*', (req, res) => {
    res.sendFile(join(__dirname, 'index.html'));
});

const server = createServer(app);
server.listen(PORT, () => {
    console.log(`\n  🌸 MindBloom Server running at http://localhost:${PORT}\n`);
});
