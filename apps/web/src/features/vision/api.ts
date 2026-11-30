import type { ImageFile, UploadSlot, VisionItem, VisionItemPatch } from '@ascend/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ApiError, isApiError, request } from '@/api/client';
import { errorMessage } from '@/lib/errors';
import { toast } from '@/ui';
import { move } from './layout';
import { UnreadableImageError, prepareImage } from './prepare';

export const visionKeys = { all: ['vision-items'] as const };

export const visionQuery = queryOptions({
  queryKey: visionKeys.all,
  queryFn: ({ signal }) => request<VisionItem[]>('/vision-items', { signal }),
  // Image URLs are short-lived but stable for half an hour: refetching sooner would change nothing.
  staleTime: 10 * 60_000,
});

export const useVisionItems = () => useQuery(visionQuery);

/** Codes this feature has its own words for; anything else falls back to the common dictionary. */
const OWN_CODES = new Set([
  'file_invalid',
  'file_not_uploaded',
  'upload_slots_exhausted',
  'vision_board_full',
  'upload_failed',
  'image_unreadable',
  'payload_too_large',
]);

export function visionError(t: TFunction, error: unknown): string {
  if (error instanceof UnreadableImageError) return t('vision:errors.image_unreadable');
  if (isApiError(error) && OWN_CODES.has(error.code)) return t(`vision:errors.${error.code}`);
  return errorMessage(t, error);
}

/**
 * The whole way of one picture: shrink it on the device, reserve a slot, send the bytes straight to the
 * store with the request the slot dictates, and ask the API to check what arrived.
 */
export async function uploadImage(file: Blob): Promise<ImageFile> {
  const prepared = await prepareImage(file);
  const slot = await request<UploadSlot>('/files/upload-slots', {
    method: 'POST',
    body: { contentType: prepared.contentType, sizeBytes: prepared.blob.size },
  });
  let response: Response;
  try {
    response = await fetch(slot.upload.url, {
      method: slot.upload.method,
      headers: slot.upload.headers as Record<string, string>,
      body: prepared.blob,
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (!response.ok) throw new ApiError(response.status, 'upload_failed');
  return request<ImageFile>(`/files/${slot.fileId}/confirm`, { method: 'POST' });
}

export interface NewVisionItem {
  file: Blob;
  caption: string;
  goalId: string | null;
}

export function useAddVisionItem() {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async ({ file, caption, goalId }: NewVisionItem) => {
      const image = await uploadImage(file);
      return request<VisionItem>('/vision-items', {
        method: 'POST',
        body: { fileId: image.id, caption, goalId },
      });
    },
    onSuccess: (item) => {
      client.setQueryData<VisionItem[]>(visionKeys.all, (items) => (items ? [...items, item] : [item]));
      toast(t('vision:toasts.added'), { tone: 'success' });
    },
    onError: (error) => toast(visionError(t, error), { tone: 'danger' }),
  });
}

export function useUpdateVisionItem() {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: VisionItemPatch }) =>
      request<VisionItem>(`/vision-items/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: (item) => {
      client.setQueryData<VisionItem[]>(visionKeys.all, (items) =>
        items?.map((current) => (current.id === item.id ? item : current)),
      );
      toast(t('vision:toasts.saved'), { tone: 'success' });
    },
    onError: (error) => toast(visionError(t, error), { tone: 'danger' }),
  });
}

export function useDeleteVisionItem() {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (id: string) => request<void>(`/vision-items/${id}`, { method: 'DELETE' }),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: visionKeys.all });
      const previous = client.getQueryData<VisionItem[]>(visionKeys.all);
      client.setQueryData<VisionItem[]>(visionKeys.all, (items) => items?.filter((item) => item.id !== id));
      return { previous };
    },
    onSuccess: () => toast(t('vision:toasts.deleted')),
    onError: (error, _id, context) => {
      if (context?.previous) client.setQueryData(visionKeys.all, context.previous);
      toast(visionError(t, error), { tone: 'danger' });
    },
  });
}

/** Moves one image on the board. The grid changes at once; the server confirms the whole order. */
export function useMoveVisionItem() {
  const client = useQueryClient();
  const { t } = useTranslation();
  const mutation = useMutation({
    mutationFn: (ids: string[]) =>
      request<VisionItem[]>('/vision-items/order', { method: 'PUT', body: { ids } }),
    onError: (error) => {
      toast(visionError(t, error), { tone: 'danger' });
      void client.invalidateQueries({ queryKey: visionKeys.all });
    },
  });
  return (from: number, to: number): void => {
    const items = client.getQueryData<VisionItem[]>(visionKeys.all);
    if (!items) return;
    const next = move(items, from, to).map((item, position) => ({ ...item, position }));
    void client.cancelQueries({ queryKey: visionKeys.all });
    client.setQueryData<VisionItem[]>(visionKeys.all, next);
    mutation.mutate(next.map((item) => item.id));
  };
}
