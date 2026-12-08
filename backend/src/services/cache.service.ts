import { redisClient } from "../lib/redis.js";
import { logger } from "../config/logger.js";

const PRODUCT_CACHE_VERSION_KEY = "products:cache-version";

export const getProductCacheKey = async (key: string): Promise<string | null> => {
  if (!redisClient.isReady) return null;

  try {
    const version = (await redisClient.get(PRODUCT_CACHE_VERSION_KEY)) ?? "0";
    return `products:${version}:${key}`;
  } catch (error) {
    logger.warn({ err: error }, "Product cache key lookup failed");
    return null;
  }
};

export const invalidateProductCache = async () => {
  if (!redisClient.isReady) return;

  try {
    await redisClient.incr(PRODUCT_CACHE_VERSION_KEY);
  } catch (error) {
    logger.warn({ err: error }, "Product cache invalidation failed");
  }
};

export const getCache = async (key:string) => {
  const value = await redisClient.get(key);

  if (!value) {
    return null;
  }

  return JSON.parse(value);
};

export const setCache = async (
  key:string,
  value:any,
  ttlSeconds = 86400
) => {
  await redisClient.set(
    key,
    JSON.stringify(value),
    {
      EX: ttlSeconds,
    }
  );
};