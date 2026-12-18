// Garment photos live in a private Supabase Storage bucket under
// "<user id>/<uuid>.jpg". Records only keep that path. A photo that could not
// be uploaded yet (offline) is kept as a data: URL and uploaded by the next
// sync, see store.js.

import { getSupabase } from './supabase.js';
import { PHOTO_BUCKET } from './config.js';

const SIGNED_URL_SECONDS = 60 * 60 * 24 * 7;
const urlCache = new Map();

export function isDataUrl(value) {
  return typeof value === 'string' && value.startsWith('data:');
}

// What to put in an <img src>. Returns '' while a signed URL is not known yet.
export function photoSrc(value) {
  if (!value) return '';
  if (isDataUrl(value)) return value;
  return urlCache.get(value) || '';
}

export function prepareImage(file, maxDimension) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        resolve(await resizeImage(reader.result, maxDimension));
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error('Unable to read image'));
    reader.readAsDataURL(file);
  });
}

export function resizeImage(source, maxDimension) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    image.onerror = () => reject(new Error('Unable to prepare image'));
    image.src = source;
  });
}

export async function uploadDataUrl(userId, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const extension = blob.type === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await getSupabase().storage.from(PHOTO_BUCKET).upload(path, blob, {
    contentType: blob.type || 'image/jpeg',
    upsert: false
  });
  if (error) throw error;
  urlCache.set(path, dataUrl);
  return path;
}

// Tries to upload right away; falls back to keeping the data: URL so the
// photo is not lost when offline.
export async function storePhoto(userId, dataUrl) {
  try {
    return await uploadDataUrl(userId, dataUrl);
  } catch (error) {
    console.warn('Photo upload postponed', error);
    return dataUrl;
  }
}

export async function refreshPhotoUrls(paths) {
  const unique = [...new Set(paths.filter(path => path && !isDataUrl(path) && !urlCache.has(path)))];
  if (!unique.length) return;
  const { data, error } = await getSupabase().storage.from(PHOTO_BUCKET).createSignedUrls(unique, SIGNED_URL_SECONDS);
  if (error) {
    console.warn('Could not load photo links', error);
    return;
  }
  data.forEach(entry => {
    if (entry.signedUrl && entry.path) urlCache.set(entry.path, entry.signedUrl);
  });
}

export async function removePhotos(paths) {
  const stored = [...new Set(paths.filter(path => path && !isDataUrl(path)))];
  if (!stored.length) return;
  const { error } = await getSupabase().storage.from(PHOTO_BUCKET).remove(stored);
  if (error) console.warn('Could not remove photos', error);
  stored.forEach(path => urlCache.delete(path));
}

export async function removeAllPhotos(userId) {
  const bucket = getSupabase().storage.from(PHOTO_BUCKET);
  for (;;) {
    const { data, error } = await bucket.list(userId, { limit: 100 });
    if (error) throw error;
    if (!data.length) return;
    const { error: removeError } = await bucket.remove(data.map(file => `${userId}/${file.name}`));
    if (removeError) throw removeError;
  }
}
