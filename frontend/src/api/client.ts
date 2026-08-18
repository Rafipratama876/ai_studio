const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${path} failed (${res.status}): ${body}`);
  }
  return res.json();
}

export interface WallPreset {
  id: string;
  name: string;
  imageUrl: string;
  description?: string;
}

export interface SignSpec {
  channelLetterType: string;
  faceColor: string;
  faceColorTreatment: string;
  trimCapColor: string;
  returnColor: string;
  returnDepth: string;
  installationMethod: string;
  backerPanelOption: string;
  backerPanelColor?: string | null;
  quantity: number;
  showSizesOnProof: boolean;
  materialsThicknessShown: boolean;
}

export interface Render {
  id: string;
  version: number;
  dayImageUrl: string;
  nightImageUrl: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'USER' | 'AGENT';
  content: string;
  createdAt: string;
}

export interface Design {
  id: string;
  name: string;
  logoUrl?: string | null;
  logoText?: string | null;
  wallPresetId?: string | null;
  wallPreset?: WallPreset | null;
  customWallImageUrl?: string | null;
  widthInches?: number | null;
  heightInches?: number | null;
  areaSqFt?: number | null;
  status: 'DRAFT' | 'RENDERING' | 'READY' | 'APPROVED';
  spec?: SignSpec | null;
  renders: Render[];
  chatMessages?: ChatMessage[];
}

async function uploadFile<T>(path: string, file: Blob, filename: string): Promise<T> {
  const form = new FormData();
  form.append('file', file, filename);
  const res = await fetch(`${BASE_URL}${path}`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Upload ${path} failed (${res.status}): ${await res.text()}`);
  return res.json();
}

export const api = {
  listWallPresets: () => request<WallPreset[]>('/wall-presets'),
  listDesigns: () => request<Design[]>('/designs'),
  getDesign: (id: string) => request<Design>(`/designs/${id}`),
  createDesign: (name: string) => request<Design>('/designs', { method: 'POST', body: JSON.stringify({ name }) }),
  updateLogo: (id: string, data: { logoUrl?: string; logoText?: string }) =>
    request<Design>(`/designs/${id}/logo`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateWallPosition: (
    id: string,
    data: {
      wallPresetId?: string;
      customWallImageUrl?: string;
      positionX: number;
      positionY: number;
      scale: number;
      widthInches: number;
      heightInches: number;
    },
  ) => request<Design>(`/designs/${id}/wall-position`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateSpec: (id: string, data: Partial<SignSpec>) =>
    request<SignSpec>(`/designs/${id}/spec`, { method: 'PATCH', body: JSON.stringify(data) }),
  generateRender: (id: string) => request<Render>(`/designs/${id}/render`, { method: 'POST' }),
  revise: (id: string, message: string) =>
    request<{ agentMessage: ChatMessage; render: Render | null; specChanged: boolean }>(`/designs/${id}/revise`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  approve: (id: string) => request<Design>(`/designs/${id}/approve`, { method: 'PATCH' }),
  exportPdf: (id: string) => request<{ url: string }>(`/designs/${id}/export/pdf`, { method: 'POST' }),
  uploadLogo: (file: Blob, filename: string) => uploadFile<{ url: string }>('/uploads/image/logos', file, filename),
  uploadWallPhoto: (file: Blob, filename: string) => uploadFile<{ url: string }>('/uploads/image/walls', file, filename),
  removeBackground: (file: Blob, filename: string) =>
    uploadFile<{ url: string }>('/uploads/logo/remove-background', file, filename),
  assetUrl: (path: string) => `${BASE_URL}${path}`,
};
