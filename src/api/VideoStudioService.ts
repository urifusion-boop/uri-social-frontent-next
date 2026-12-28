import { UriHttpClient } from '@/src/configs/http.config';
import { socialMediaAgentRoutes } from '@/src/constants/routes/socialMediaAgentRoutes';
import type { UriResponse } from '@/src/models/responses/UriResponse';

export type StudioMode = 'text' | 'image' | 'reference' | 'edit' | 'extend';
export type StudioShape = '9:16' | '1:1' | '16:9' | '4:3' | '3:4' | 'match';
export type StudioQuality = '480p' | '720p';
export type StudioSound = 'on' | 'no_music' | 'off';
export type AssetKind = 'character' | 'location';
export type AdSubject = 'product' | 'service' | 'idea';

export interface StudioOptions {
  shapes: StudioShape[];
  qualities: StudioQuality[];
  min_seconds: number;
  max_seconds: number;
  max_extend_seconds: number;
  max_edit_seconds: number;
  max_references: number;
  max_joined_clips: number;
  words_per_second: number;
  ad_styles: { key: string; name: string; hint: string }[];
  draw_credits: number;
}

export interface StudioQuote {
  billing: 'off' | 'shadow' | 'on';
  credits_required?: number;
  balance?: number | null;
  sufficient?: boolean;
}

export interface StudioClip {
  job_id: string;
  status: 'making' | 'ready' | 'failed';
  video_url: string | null;
  error: string | null;
  slow: boolean;
  title: string;
  kind: 'clip' | 'advert';
  mode: StudioMode | null;
  seconds: number | null;
  shape: StudioShape | null;
  use_logo: boolean;
  created_at: string | null;
}

export interface StudioClipRequest {
  mode: StudioMode;
  kind?: 'clip' | 'advert';
  title?: string;
  prompt: string;
  seconds: number;
  shape?: StudioShape;
  quality?: StudioQuality;
  sound?: StudioSound;
  image_url?: string;
  video_url?: string;
  references?: { url: string; role: 'product' | 'reference' }[];
  asset_ids?: string[];
  spoken_line?: string;
  on_camera?: boolean;
  use_logo?: boolean;
}

export interface StudioAsset {
  id: string;
  kind: AssetKind;
  name: string;
  description: string;
  image_url: string | null;
  status: 'drawing' | 'ready' | 'failed';
  error: string | null;
}

export interface StudioUpload {
  kind: 'image' | 'video';
  url: string;
  seconds?: number;
}

export interface AdvertPlan {
  title: string;
  scene: string;
  spoken_line: string;
  on_camera: boolean;
  seconds: number;
}

/** What went wrong, in words for the customer, and whether topping up would fix it. */
export interface StudioProblem {
  message: string;
  needsCredits: boolean;
}

export function studioProblem(error: unknown): StudioProblem {
  const response = (error as { response?: { status?: number; data?: { detail?: unknown; responseMessage?: unknown } } })
    ?.response;
  const said = response?.data?.detail ?? response?.data?.responseMessage;
  return {
    message:
      typeof said === 'string' && said ? said : 'Something went wrong. Please check your connection and try again.',
    needsCredits: response?.status === 402,
  };
}

const base = () => socialMediaAgentRoutes.videoStudio;

async function get<T>(path: string): Promise<T> {
  const response = await UriHttpClient.getClient().get<UriResponse<T>>(`${base()}${path}`);
  return response.data.responseData as T;
}

async function post<T>(path: string, body: unknown, timeout = 60000, idempotencyKey?: string): Promise<T> {
  // The shared client defaults to JSON, and axios turns a FormData body sent as JSON into JSON: the file
  // is lost and the server answers "file: field required". Files go as multipart (axios adds the boundary).
  const headers = {
    ...(body instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {}),
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  };
  const response = await UriHttpClient.getClient().post<UriResponse<T>>(`${base()}${path}`, body, { timeout, headers });
  return response.data.responseData as T;
}

export const VideoStudioService = {
  options: () => get<StudioOptions>('/options'),
  quote: (mode: StudioMode, seconds: number) => post<StudioQuote>('/quote', { mode, seconds }),
  makeClip: (request: StudioClipRequest, key: string) => post<StudioClip>('/clips', request, 60000, key),
  clips: async () => (await get<{ clips: StudioClip[] }>('/clips')).clips,
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return post<StudioUpload>('/upload', form, 300000);
  },
  transcribe: (audio: Blob) => {
    const form = new FormData();
    form.append('audio', audio, 'voice-note');
    return post<{ text: string }>('/transcribe', form, 90000);
  },
  finish: (jobIds: string[], useLogo: boolean) =>
    post<{ video_url: string }>('/finish', { job_ids: jobIds, use_logo: useLogo }, 300000),
  planAdvert: (request: {
    brief: string;
    subject: AdSubject;
    style: string;
    seconds: number;
    business_name: string;
    has_product_photo: boolean;
    asset_ids: string[];
  }) => post<AdvertPlan>('/adverts/plan', request, 90000),
  assets: async () => (await get<{ assets: StudioAsset[] }>('/assets')).assets,
  addAsset: (request: { kind: AssetKind; name: string; description: string; image_url: string }, key: string) =>
    post<StudioAsset>('/assets', request, 60000, key),
  deleteAsset: async (id: string) => {
    await UriHttpClient.getClient().delete(`${base()}/assets/${id}`);
  },
};
