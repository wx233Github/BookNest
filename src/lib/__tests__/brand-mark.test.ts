import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BrandMark } from '@/components/brand-mark';
import { brand } from '../app-config';

test('brand 配置使用 Shelvo 品牌文案', () => {
  assert.equal(brand.name, 'Shelvo');
  assert.equal(brand.tagline, '让书签整理与同步更简单');
});

test('BrandMark 渲染 Shelvo 品牌名称与中文 tagline', () => {
  const markup = renderToStaticMarkup(createElement(BrandMark));

  assert.match(markup, /Shelvo/);
  assert.match(markup, /让书签整理与同步更简单/);
});

test('BrandMark compact 渲染 Shelvo 品牌名称', () => {
  const markup = renderToStaticMarkup(createElement(BrandMark, { compact: true }));

  assert.match(markup, /Shelvo/);
});

test('manifest 使用 Shelvo 扩展名称与中文描述', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../../manifest.json', import.meta.url), 'utf8')) as {
    name: string;
    description: string;
  };

  assert.equal(manifest.name, 'Shelvo');
  assert.equal(manifest.description, '让书签整理与同步更简单');
});
