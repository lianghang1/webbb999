import { defineEventHandler, getRequestURL, setResponseStatus } from 'h3';

export default defineEventHandler((event) => {
  // /api/ 下未实现的接口返回结构化 404，避免前端拿到 HTML 后 JSON 解析失败。
  // 墓园域 area/grid/tomb 等若将来要走 mock，需在此服务补充对应路由文件。
  const pathname = getRequestURL(event).pathname;
  if (pathname.startsWith('/api/')) {
    setResponseStatus(event, 404);
    return {
      code: 404,
      data: null,
      error: 'Not Found',
      message: `未实现的 mock 接口: ${pathname}`,
    };
  }
  return `
<h1>Hello Vben Admin</h1>
<h2>Mock service is running</h2>
<ul>
<li><a href="/api/auth/login">/api/auth/login</a></li>
<li><a href="/api/auth/codes">/api/auth/codes</a></li>
<li><a href="/api/user/info">/api/user/info</a></li>
<li><a href="/api/menu/all">/api/menu/all</a></li>
<li><a href="/api/auth/logout">/api/auth/logout</a></li>
</ul>
`;
});
