import type { NetworkAdapter } from '../adapters/network';

export interface WebDAVConfig {
  baseUrl: string;
  username: string;
  password?: string;
  authType: 'basic' | 'bearer';
}

export interface WebDAVFile {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: string;
  etag?: string;
}

export interface WebDAVTestResult {
  ok: boolean;
  latency: number;
  message: string;
}

export class WebDAVRequestError extends Error {
  status?: number;
  path: string;
  operation: 'download' | 'upload' | 'delete' | 'list' | 'mkdir';

  constructor(message: string, options: { status?: number; path: string; operation: 'download' | 'upload' | 'delete' | 'list' | 'mkdir' }) {
    super(message);
    this.name = 'WebDAVRequestError';
    this.status = options.status;
    this.path = options.path;
    this.operation = options.operation;
  }
}

export class WebDAVClient {
  private config: WebDAVConfig;
  private network: NetworkAdapter;
  
  constructor(config: WebDAVConfig, network: NetworkAdapter) {
    this.config = config;
    this.network = network;
  }
  
  private getAuthHeader(): Record<string, string> {
    if (this.config.authType === 'bearer') {
      return {
        'Authorization': `Bearer ${this.config.password}`
      };
    }
    
    const credentials = btoa(`${this.config.username}:${this.config.password || ''}`);
    return {
      'Authorization': `Basic ${credentials}`
    };
  }
  
  private ensureTrailingSlash(url: string): string {
    return url.endsWith('/') ? url : url + '/';
  }
  
  async testConnection(): Promise<WebDAVTestResult> {
    const startTime = Date.now();
    
    try {
      const baseUrl = this.ensureTrailingSlash(this.config.baseUrl);
      let response: Response;

      if (this.config.authType === 'basic') {
        response = await this.network.fetch(baseUrl, {
          method: 'HEAD',
          headers: {
            ...this.getAuthHeader(),
          },
        });

        if (response.status === 403) {
          response = await this.network.fetch(baseUrl, {
            method: 'PROPFIND',
            headers: {
              ...this.getAuthHeader(),
              'Depth': '0'
            }
          });
        }
      } else {
        response = await this.network.fetch(baseUrl, {
          method: 'PROPFIND',
          headers: {
            ...this.getAuthHeader(),
            'Depth': '0'
          }
        });
      }
      
      const latency = Date.now() - startTime;
      
      if (response.ok || response.status === 207) {
        return {
          ok: true,
          latency,
          message: `连接成功，延迟 ${latency}ms`
        };
      }
      
      if (response.status === 401) {
        return {
          ok: false,
          latency,
          message: '认证失败：请检查用户名和密码'
        };
      }
      
      return {
        ok: false,
        latency,
        message: `连接失败：HTTP ${response.status}`
      };
    } catch (error) {
      return {
        ok: false,
        latency: Date.now() - startTime,
        message: `连接失败：${error instanceof Error ? error.message : '未知错误'}`
      };
    }
  }
  
  async uploadFile(path: string, content: string): Promise<void> {
    const response = await this.network.put(
      `${this.ensureTrailingSlash(this.config.baseUrl)}${path}`,
      content,
      this.getAuthHeader()
    );
    
    if (!response.ok) {
      throw new WebDAVRequestError(`上传失败：HTTP ${response.status}`, { status: response.status, path, operation: 'upload' });
    }
  }
  
  async downloadFile(path: string): Promise<string> {
    const response = await this.network.get(
      `${this.ensureTrailingSlash(this.config.baseUrl)}${path}`,
      this.getAuthHeader()
    );
    
    if (!response.ok) {
      throw new WebDAVRequestError(`下载失败：HTTP ${response.status}`, { status: response.status, path, operation: 'download' });
    }
    
    return response.text();
  }
  
  async deleteFile(path: string): Promise<void> {
    const response = await this.network.delete(
      `${this.ensureTrailingSlash(this.config.baseUrl)}${path}`,
      this.getAuthHeader()
    );
    
    if (!response.ok && response.status !== 404) {
      throw new WebDAVRequestError(`删除失败：HTTP ${response.status}`, { status: response.status, path, operation: 'delete' });
    }
  }
  
  async listFiles(path: string = '/'): Promise<WebDAVFile[]> {
    const response = await this.network.fetch(
      `${this.ensureTrailingSlash(this.config.baseUrl)}${path}`,
      {
        method: 'PROPFIND',
        headers: {
          ...this.getAuthHeader(),
          'Depth': '1'
        }
      }
    );
    
    if (!response.ok) {
      throw new WebDAVRequestError(`列表获取失败：HTTP ${response.status}`, { status: response.status, path, operation: 'list' });
    }
    
    const text = await response.text();
    return this.parseDirectoryListing(text);
  }
  
  async createDirectory(path: string): Promise<void> {
    const response = await this.network.fetch(
      `${this.ensureTrailingSlash(this.config.baseUrl)}${path}`,
      {
        method: 'MKCOL',
        headers: this.getAuthHeader()
      }
    );
    
    if (!response.ok && response.status !== 405) {
      throw new WebDAVRequestError(`创建目录失败：HTTP ${response.status}`, { status: response.status, path, operation: 'mkdir' });
    }
  }
  
  async fileExists(path: string): Promise<boolean> {
    try {
      const response = await this.network.fetch(
        `${this.ensureTrailingSlash(this.config.baseUrl)}${path}`,
        {
          method: 'HEAD',
          headers: this.getAuthHeader(),
        }
      );
      return response.ok;
    } catch (error) {
      console.warn('[WebDAVClient] 检查文件是否存在失败:', error);
      return false;
    }
  }
  
  private parseDirectoryListing(xml: string): WebDAVFile[] {
    const files: WebDAVFile[] = [];
    
    const hrefRegex = /<d:href>([^<]+)<\/d:href>/g;
    const displayNameRegex = /<d:displayname>([^<]+)<\/d:displayname>/g;
    const resourceTypeRegex = /<d:resourcetype>(?:<d:collection>)?<\/d:resourcetype>/g;
    const getContentLengthRegex = /<d:getcontentlength>([^<]+)<\/d:getcontentlength>/g;
    const getLastModifiedRegex = /<d:getlastmodified>([^<]+)<\/d:getlastmodified>/g;
    
    const hrefs = [...xml.matchAll(hrefRegex)].map(m => decodeURIComponent(m[1]));
    const displayNames = [...xml.matchAll(displayNameRegex)].map(m => m[1]);
    const resourceTypes = [...xml.matchAll(resourceTypeRegex)].map(m => m[0].includes('collection'));
    const contentLengths = [...xml.matchAll(getContentLengthRegex)].map(m => m[1]);
    const lastModifieds = [...xml.matchAll(getLastModifiedRegex)].map(m => m[1]);
    
    for (let i = 1; i < hrefs.length; i++) {
      const href = hrefs[i];
      const relativePath = href.replace(this.config.baseUrl, '').replace(/^\//, '');
      
      files.push({
        name: displayNames[i] || relativePath.split('/').pop() || '',
        path: relativePath,
        isDirectory: resourceTypes[i] || false,
        size: contentLengths[i] ? parseInt(contentLengths[i], 10) : undefined,
        lastModified: lastModifieds[i]
      });
    }
    
    return files;
  }
  
  static createFromSettings(
    settings: { baseUrl: string; username: string; password: string; authType: 'basic' | 'bearer' },
    network: NetworkAdapter
  ): WebDAVClient {
    return new WebDAVClient(settings, network);
  }
}
