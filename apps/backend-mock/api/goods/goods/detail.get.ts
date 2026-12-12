import { eventHandler, getQuery } from 'h3';
import { getGoodsDetail } from '~/utils/goods-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import {
  unAuthorizedResponse,
  useResponseError,
  useResponseSuccess,
} from '~/utils/response';

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  const query = getQuery(event);
  const id = Array.isArray(query.id) ? (query.id[0] ?? '') : (query.id ?? '');
  const detail = getGoodsDetail(id);
  if (!detail) return useResponseError(`商品不存在：${id}`);
  return useResponseSuccess(detail);
});
