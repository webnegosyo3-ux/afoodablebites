import { useState } from 'react';
import { supabase } from '../lib/supabase';

const MAX_IMAGE_DIMENSION = 1000;
const COMPRESS_QUALITY = 0.82;
const SKIP_COMPRESS_BYTES = 100 * 1024; // 100 KB

/**
 * Resizes and compresses JPEG/PNG/WebP images client-side before upload to
 * cut Supabase Storage egress dramatically. Animated GIFs and small files
 * are returned untouched.
 */
async function optimizeImageForUpload(
  file: File
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  const originalExt = file.name.split('.').pop() || 'jpg';
  if (file.type === 'image/gif' || file.size <= SKIP_COMPRESS_BYTES) {
    return { blob: file, ext: originalExt, contentType: file.type };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, ext: originalExt, contentType: file.type };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', COMPRESS_QUALITY)
    );
    if (webpBlob && webpBlob.size < file.size) {
      return { blob: webpBlob, ext: 'webp', contentType: 'image/webp' };
    }

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', COMPRESS_QUALITY)
    );
    if (jpegBlob && jpegBlob.size < file.size) {
      return { blob: jpegBlob, ext: 'jpg', contentType: 'image/jpeg' };
    }

    return { blob: file, ext: originalExt, contentType: file.type };
  } catch {
    return { blob: file, ext: originalExt, contentType: file.type };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const useImageUpload = () => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const uploadImage = async (file: File): Promise<string> => {
    try {
      setUploading(true);
      setUploadProgress(0);

      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedTypes.includes(file.type)) {
        throw new Error('Please upload a valid image file (JPEG, PNG, WebP, or GIF)');
      }

      // Validate file size (1MB limit)
      const maxSize = 1 * 1024 * 1024; // 1MB
      if (file.size > maxSize) {
        throw new Error('Image size must be 1MB or less');
      }

      // Compress & resize before uploading to reduce Storage egress
      const { blob, ext, contentType } = await optimizeImageForUpload(file);
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;

      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 100);

      // Upload to Supabase Storage with 1-year cache (filenames are unique)
      const { data, error } = await supabase.storage
        .from('menu-images')
        .upload(fileName, blob, {
          cacheControl: '31536000',
          upsert: false,
          contentType
        });

      clearInterval(progressInterval);
      setUploadProgress(100);

      if (error) {
        // Provide helpful error message for bucket not found
        if (error.message.includes('Bucket not found') || error.message.includes('bucket')) {
          throw new Error(
            '❌ Storage bucket "menu-images" not found!\n\n' +
            '📋 Setup Instructions:\n' +
            '1. Go to your Supabase Dashboard\n' +
            '2. Navigate to Storage section\n' +
            '3. Click "New Bucket"\n' +
            '4. Name it: menu-images\n' +
            '5. Make it PUBLIC\n' +
            '6. Save and try uploading again\n\n' +
            'OR use the SQL command in the browser console for quick setup.'
          );
        }
        throw error;
      }

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('menu-images')
        .getPublicUrl(data.path);

      return publicUrl;
    } catch (error) {
      console.error('Error uploading image:', error);
      throw error;
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 1000);
    }
  };

  const deleteImage = async (imageUrl: string): Promise<void> => {
    try {
      // Extract file path from URL
      const urlParts = imageUrl.split('/');
      const fileName = urlParts[urlParts.length - 1];

      const { error } = await supabase.storage
        .from('menu-images')
        .remove([fileName]);

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('Error deleting image:', error);
      throw error;
    }
  };

  return {
    uploadImage,
    deleteImage,
    uploading,
    uploadProgress
  };
};