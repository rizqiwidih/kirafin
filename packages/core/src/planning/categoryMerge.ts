export function canMergeCategories(sourceId: string, targetId: string): boolean {
  return sourceId.length > 0 && targetId.length > 0 && sourceId !== targetId;
}
