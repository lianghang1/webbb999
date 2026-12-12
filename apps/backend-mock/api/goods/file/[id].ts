import { eventHandler, getRouterParam, setHeader } from 'h3';
import { fileUrl } from '~/utils/goods-store';

/** 模拟文件服务可访问地址：返回内联 SVG 图片，离线可显示。 */
export default eventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const { url } = fileUrl(id);
  setHeader(event, 'Content-Type', 'image/svg+xml; charset=utf-8');
  setHeader(event, 'Cache-Control', 'public, max-age=3600');
  if (!url?.startsWith('data:image/svg+xml;base64,')) {
    return '';
  }
  return Buffer.from(
    url.slice('data:image/svg+xml;base64,'.length),
    'base64',
  ).toString('utf8');
});
