import { countBookmarksInTree } from '@/lib/dashboard-metrics';
import type { ReviewScopeGroup } from '@/lib/review-workspace-types';

type ReviewTreeNode = {
  id: string;
  title: string;
  url?: string;
  children?: ReviewTreeNode[];
};

export const getRootGroupMeta = (id: ReviewScopeGroup['id']) =>
  id === 'toolbar'
    ? { title: '书签栏', description: '浏览器书签栏中的一级目录与直接书签。' }
    : id === 'mobile'
      ? { title: '移动书签', description: '移动端同步过来的一级目录与直接书签。' }
      : { title: '其他书签', description: '未放入书签栏的一级目录与直接书签。' };

export const detectRootGroup = (node: { id: string; title: string }, index: number): ReviewScopeGroup['id'] => {
  const normalizedTitle = node.title.trim().toLowerCase();

  if (
    node.id === '1'
    || node.id === 'toolbar_____'
    || /bookmark(s)? bar|书签栏|toolbar|favorites bar/.test(normalizedTitle)
  ) {
    return 'toolbar';
  }

  if (
    node.id === '2'
    || node.id === 'menu________'
    || /other bookmarks|其他书签|bookmarks menu|menu/.test(normalizedTitle)
  ) {
    return 'other';
  }

  if (
    node.id === '3'
    || node.id === 'mobile______'
    || /mobile bookmarks|移动书签|mobile/.test(normalizedTitle)
  ) {
    return 'mobile';
  }

  if (index === 0) return 'toolbar';
  if (index === 1) return 'other';
  if (index === 2) return 'mobile';
  return 'other';
};

export const getRootEntries = (nodes: ReviewTreeNode[]) => {
  const rootNodes = nodes.length === 1 && nodes[0].children ? nodes[0].children : nodes;
  return rootNodes.map((node, index) => ({ root: detectRootGroup(node, index), node }));
};

export const pickScopedNodes = (nodes: ReviewTreeNode[], scopeIds?: string[]) => {
  if (!scopeIds || scopeIds.length === 0) {
    return nodes;
  }

  const selected = new Set(scopeIds);
  const rootEntries = getRootEntries(nodes);
  const scopedRoots = rootEntries.flatMap(({ node }) => {
    if (selected.has(node.id)) {
      return [node];
    }

    const children = (node.children ?? []).filter((child) => selected.has(child.id));
    if (children.length === 0) {
      return [];
    }

    return [{ ...node, children }];
  });

  if (nodes.length === 1 && nodes[0].children) {
    return [{ ...nodes[0], children: scopedRoots }];
  }

  return scopedRoots;
};

export const buildReviewScopeGroups = (nodes: ReviewTreeNode[]): ReviewScopeGroup[] =>
  getRootEntries(nodes).map(({ root, node }) => {
    const meta = getRootGroupMeta(root);
    const rootChildren = node.children ?? [];

    const collectFolderOptions = (items: ReviewTreeNode[], parentId: string, segments: string[]): ReviewScopeGroup['options'] =>
      items.flatMap((item) => {
        if (!item.children || item.url) {
          return [];
        }

        const title = item.title || '未命名文件夹';
        const path = [...segments, title];

        return [
          {
            id: item.id,
            title,
            path: path.join(' / '),
            count: countBookmarksInTree(item.children ?? []),
            type: 'folder' as const,
            parentId,
          },
          ...collectFolderOptions(item.children ?? [], item.id, path),
        ];
      });

    const options = [
      {
        id: node.id,
        title: meta.title,
        path: meta.title,
        count: countBookmarksInTree(rootChildren),
        type: 'root' as const,
        parentId: null,
      },
      ...collectFolderOptions(rootChildren, node.id, [meta.title]),
    ];

    return {
      id: root,
      title: meta.title,
      description: meta.description,
      options,
    };
  });
