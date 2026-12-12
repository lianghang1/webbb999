import { eventHandler } from 'h3';
import { CATEGORIES } from '~/utils/goods-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import { unAuthorizedResponse, useResponseSuccess } from '~/utils/response';

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  return useResponseSuccess({ list: CATEGORIES, total: CATEGORIES.length });
});
