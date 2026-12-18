/**
 * ImageBB image upload (avatar, and later blog/campaign covers).
 *
 * The API key stays on the server — it is never sent to the browser and never
 * logged. Uses the global fetch/FormData (Node >= 18) instead of an extra
 * HTTP client dependency.
 *
 * Docs: https://api.imgbb.com/
 */
const env = require('../config/env');
const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');

const IMAGEBB_UPLOAD_URL = 'https://api.imgbb.com/1/upload';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (ImageBB free tier limit)

/** Accepts raw base64 or a full `data:image/...;base64,` payload. */
function stripDataUrlPrefix(value) {
  const commaIndex = value.indexOf(',');
  return value.includes('base64') && commaIndex !== -1 ? value.slice(commaIndex + 1) : value;
}

function estimateBase64Bytes(base64) {
  // base64 is ~4/3 the size of the binary payload.
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Upload an image to ImageBB.
 * @param {string} image base64 string or data URL
 * @returns {Promise<{url: string, displayUrl: string, deleteUrl: string}>}
 * @throws {ApiError} 400 when the payload is invalid, 502 when ImageBB fails
 */
async function uploadImage(image) {
  if (!env.IMAGEBB_API_KEY) {
    throw ApiError.internal('Image upload is not configured (IMAGEBB_API_KEY missing)');
  }

  if (typeof image !== 'string' || image.trim() === '') {
    throw ApiError.badRequest('Image is required');
  }

  const base64 = stripDataUrlPrefix(image.trim());
  if (estimateBase64Bytes(base64) > MAX_IMAGE_BYTES) {
    throw ApiError.badRequest('Image must be smaller than 5 MB');
  }

  const form = new FormData();
  form.append('image', base64);

  const url = `${IMAGEBB_UPLOAD_URL}?key=${encodeURIComponent(env.IMAGEBB_API_KEY)}`;

  let response;
  try {
    response = await fetch(url, { method: 'POST', body: form });
  } catch (error) {
    logger.error(`ImageBB request failed: ${error.message}`);
    throw ApiError.internal('Image upload failed');
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw ApiError.internal('Image upload returned an unexpected response');
  }

  if (!response.ok || !payload?.success || !payload.data?.url) {
    // Never log the key or the raw payload — just the provider's message.
    logger.error(`ImageBB upload rejected: ${payload?.error?.message || response.status}`);
    throw ApiError.badRequest(payload?.error?.message || 'Image upload failed');
  }

  return {
    url: payload.data.url,
    displayUrl: payload.data.display_url || payload.data.url,
    deleteUrl: payload.data.delete_url || null,
  };
}

module.exports = { uploadImage, MAX_IMAGE_BYTES };
