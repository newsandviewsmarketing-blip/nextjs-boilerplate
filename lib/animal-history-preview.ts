import { animalLifecyclePreviewEnabled } from '@/lib/animal-lifecycle-preview';

export function animalHistoryPreviewEnabled() {
  return process.env.VETCONNECT_CLINICAL_PILOT==='true' && animalLifecyclePreviewEnabled() &&
    process.env.VETCONNECT_ANIMAL_HISTORY==='1';
}
