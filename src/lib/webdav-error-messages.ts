import { WebDAVRequestError } from '@/core/webdav/client';

/** WebDAV 失败原因的分类，供界面决定展示哪句文案 */
export type WebdavErrorKind = 'auth' | 'not_found' | 'server' | 'network' | 'encrypted' | 'unknown';

export type WebdavErrorDescription = {
  kind: WebdavErrorKind;
  /** 面向用户的说明；unknown 时为原始错误信息 */
  message: string;
};

/**
 * 把 WebDAV 调用链抛上来的错误归一成「用户能据此自己解决」的说明。
 *
 * 之前错误文本在每一层各加一次前缀（`上传失败：` → `同步失败：` → …），到弹窗/toast
 * 只剩一句「上传到云端失败」，用户无法区分是账号错、网络不通还是云端数据损坏。
 * 这里按 HTTP 状态与错误类型分流，界面只负责展示 message。
 */
export const describeWebdavError = (error: unknown): WebdavErrorDescription => {
  if (error instanceof WebDAVRequestError) {
    if (error.status === 401 || error.status === 403) {
      return { kind: 'auth', message: '认证失败：WebDAV 用户名或密码不正确。' };
    }
    if (error.status === 404) {
      return { kind: 'not_found', message: '云端文件不存在，可能已被删除或尚未上传。' };
    }
    if (typeof error.status === 'number' && error.status >= 500) {
      return { kind: 'server', message: `云端服务器出错（HTTP ${error.status}），请稍后重试。` };
    }
    return { kind: 'unknown', message: error.message };
  }

  if (error instanceof Error) {
    if (/已加密/.test(error.message)) {
      return { kind: 'encrypted', message: error.message };
    }
    // fetch 在网络不可达时抛 TypeError（如 Failed to fetch）
    if (error instanceof TypeError) {
      return { kind: 'network', message: '网络连接失败，请检查网络或 WebDAV 服务器地址。' };
    }
    return { kind: 'unknown', message: error.message };
  }

  return { kind: 'unknown', message: '未知错误' };
};
