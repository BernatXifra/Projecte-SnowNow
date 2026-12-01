import { apiGet, apiPost } from './client';

export type SkierLevel = 'beginner' | 'intermediate' | 'advanced' | 'pro';

export interface SkierProfile {
  skierId: string;
  name: string;
  email: string;
  level: SkierLevel;
  isDemo: boolean;
}

export function listSkiers() {
  return apiGet<SkierProfile[]>('/api/skiers');
}

export function getSkierProfile(skierId: string) {
  return apiGet<SkierProfile>(`/api/skiers/${encodeURIComponent(skierId)}`);
}

export function loginWithCredentials(email: string, password: string) {
  return apiPost<SkierProfile>('/api/skiers/login', { email, password });
}

export function loginWithDemoSkier(skierId: string) {
  return apiPost<SkierProfile>('/api/skiers/login', { skierId });
}

export function registerSkier(input: {
  name: string;
  email: string;
  password: string;
  level?: SkierLevel;
}) {
  return apiPost<SkierProfile>('/api/skiers/register', input);
}
