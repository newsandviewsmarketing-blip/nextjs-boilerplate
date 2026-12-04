export function animalLifecyclePreviewEnabled() {
  return process.env.VETCONNECT_ANIMAL_LIFECYCLE === '1' &&
    (process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development');
}
