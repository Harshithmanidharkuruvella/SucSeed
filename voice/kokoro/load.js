import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
env.cacheDir = new URL('./model/', import.meta.url).pathname.replaceAll('%20', ' ');
export const load = () => KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
