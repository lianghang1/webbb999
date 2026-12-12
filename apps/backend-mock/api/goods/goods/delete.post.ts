import { eventHandler, readBody } from 'h3';
import { deleteGoods } from '~/utils/goods-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import { unAuthorizedResponse, useResponseSuccess } from '~/utils/response';

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  const body = await readBody(event);
  if (body?.id !== undefined && body?.id !== null) deleteGoods(String(body.id));
  return useResponseSuccess(null);
});
