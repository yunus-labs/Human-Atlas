import type { Catalog } from './types';
export type AnatomyLoadJob = Catalog['chunks'][number] & {sourceUrls?: string[]};
/** Male keeps its original download path. Only use complete, consistent female bundles. */
export function anatomyLoadJobs(catalog: Catalog): AnatomyLoadJob[] {
  const bundles = catalog.sex === 'female' ? catalog.overviewBundles : undefined;
  if (!bundles?.length) return catalog.chunks;
  const original = new Map(catalog.chunks.map(c => [c.url,c]));
  const urls = bundles.flatMap(b => b.sourceUrls);
  const ids = bundles.flatMap(b => b.meshIds);
  if (urls.length !== original.size || new Set(urls).size !== original.size ||
      urls.some(url => !original.has(url)) || ids.length !== catalog.components.length ||
      new Set(ids).size !== ids.length || bundles.some(b => {
        const expected = new Set(b.sourceUrls.flatMap(url => original.get(url)?.meshIds ?? []));
        return expected.size !== b.meshIds.length || b.meshIds.some(id => !expected.has(id));
      })) return catalog.chunks;
  return bundles;
}
