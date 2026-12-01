import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIDRCurrency(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
}

/**
 * Normalizes pasted image URLs (including Google Drive & Dropbox share links)
 * and upgrades image size parameters so photos render in HD when displayed.
 */
export function normalizeImageUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();
  if (!url) return '';

  // Allow relative paths and data/blob URLs directly
  if (url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  // Convert Google Drive share links into HD direct image URLs (=s2400 preserves aspect ratio up to 2400px)
  // e.g. https://drive.google.com/file/d/<ID>/view?usp=sharing
  const driveFileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}=s2400`;
  }

  // e.g. https://drive.google.com/open?id=<ID> or uc?id=<ID>
  const driveOpenMatch = url.match(/drive\.google\.com\/(?:open|uc)\?.*[?&]?id=([a-zA-Z0-9_-]+)/i);
  if (driveOpenMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${driveOpenMatch[1]}=s2400`;
  }

  // Upgrade existing Google Drive lh3 links without explicit size suffix to HD (=s2400)
  if (/^https?:\/\/lh3\.googleusercontent\.com\/d\/[a-zA-Z0-9_-]+$/i.test(url)) {
    return `${url}=s2400`;
  }

  // Convert Dropbox ?dl=0 share link to raw=1
  if (/dropbox\.com/i.test(url)) {
    url = url.replace(/[?&]dl=0/gi, (m) => (m.startsWith('?') ? '?raw=1' : '&raw=1'));
  }

  // Upgrade Unsplash low-res query parameters to HD
  if (/images\.unsplash\.com/i.test(url)) {
    url = url
      .replace(/([?&])w=\d+/i, '$1w=1920')
      .replace(/([?&])q=\d+/i, '$1q=95');
  }

  return url;
}

