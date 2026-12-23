kokoro-js 1.2.1 + @huggingface/transformers 3.8.1 (Apache-2.0), bundled for the browser so the voice engine does not depend on a CDN.
The voice MODEL (about 90 MB) is still downloaded once from huggingface.co.
Rebuild: npm i kokoro-js@1.2.1 esbuild && echo "export { KokoroTTS } from 'kokoro-js'; export { env } from '@huggingface/transformers';" > e.js && npx esbuild e.js --bundle --format=esm --platform=browser --minify --outfile=kokoro.bundle.js
