# STUDYOS V4 — Real AI Tutor

## Real now
- Supabase student accounts
- Per-student tasks, focus sessions and progress
- Per-student AI conversation history
- Real AI tutor through a secure Vercel API route
- School / Exam / NEET / Deep dive modes
- Image questions (PNG/JPG/WebP up to 2.5 MB)

## 1. Supabase
Run the entire updated `setup.sql` in Supabase SQL Editor. This adds the `ai_messages` table.

## 2. OpenAI
Create an API key at https://platform.openai.com/. Never put it in `config.js`, `app.js`, GitHub, or browser code.

## 3. Vercel
Push this project to GitHub and import it into Vercel. The `api/ask.js` file becomes the `/api/ask` serverless endpoint.

Add Vercel Environment Variables:
- `OPENAI_API_KEY` = your OpenAI API key
- `OPENAI_MODEL` = `gpt-5.6-luna`
- `SUPABASE_URL` = your Supabase project URL
- `SUPABASE_ANON_KEY` = your Supabase publishable/anon key

Redeploy after adding variables.

## 4. Browser config
Keep only your Supabase URL and publishable/anon key in `config.js`.

## 5. Test
Open the deployed STUDYOS site → log in → AI Doubt Solver → ask `Who discovered gravity?` → try an image question.

AI usage can cost money. Set usage limits/budgets and monitor API usage before opening the app publicly.
