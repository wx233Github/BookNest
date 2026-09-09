type ReviewFolderNode = {
  id: string;
  title: string;
  url?: string;
  children?: ReviewFolderNode[];
};

export const collectFolderReviewSummary = (
  nodes: ReviewFolderNode[],
  onVisit?: () => void
): Array<{ id: string; title: string; count: number }> => {
  const folders: Array<{ id: string; title: string; count: number }> = [];

  const scanFolders = (items: ReviewFolderNode[], parentTitle = '根目录') => {
    for (const node of items) {
      onVisit?.();
      if (node.children && !node.url) {
        const bookmarkCount = node.children.filter((child) => child.url).length;
        if (bookmarkCount > 0) {
          folders.push({
            id: node.id,
            title: node.title || parentTitle,
            count: bookmarkCount,
          });
        }
        scanFolders(node.children, node.title || parentTitle);
      }
    }
  };

  scanFolders(nodes);
  return folders;
};
