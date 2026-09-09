import type { BookmarkNode } from '../types/bookmark';
import type { BookmarkAdapter } from '../adapters/bookmark';

export interface SearchOptions {
  searchUrl?: boolean;
  limit?: number;
}

export interface SearchResult {
  id: string;
  title: string;
  url: string;
  parentId: string | null;
  path: string;
}

interface NodeWithPath extends BookmarkNode {
  parentId: string | null;
  path: string;
}

function flattenTree(nodes: BookmarkNode[], parentPath: string = '', parentId: string | null = null): NodeWithPath[] {
  const result: NodeWithPath[] = [];
  for (const node of nodes) {
    const path = parentPath ? `${parentPath}/${node.title}` : node.title;
    result.push({ ...node, parentId, path });
    if (node.children) {
      result.push(...flattenTree(node.children, path, node.id));
    }
  }
  return result;
}

export async function searchBookmarks(
  adapter: BookmarkAdapter,
  query: string,
  options: SearchOptions = {}
): Promise<SearchResult[]> {
  if (!query.trim()) return [];

  const tree = await adapter.getTree();
  const allNodes = flattenTree(tree);

  const normalizedQuery = query.toLowerCase().trim();
  const limit = options.limit ?? 50;

  const matches = allNodes.filter((node) => {
    if (!node.url) return false;

    const titleMatch = node.title.toLowerCase().includes(normalizedQuery);
    const urlMatch = options.searchUrl && node.url.toLowerCase().includes(normalizedQuery);

    return titleMatch || urlMatch;
  });

  return matches.slice(0, limit).map((node) => ({
    id: node.id,
    title: node.title,
    url: node.url!,
    parentId: node.parentId,
    path: node.path,
  }));
}
