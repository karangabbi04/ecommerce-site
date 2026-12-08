// File: src/lib/distributedLock.ts

import { redisClient } from "./redis.js";
import { logger } from "../config/logger.js";

/**
 * STEP 1: Lock acquire karo
 * Returns: true (lock mil gaya) ya false (kisi ke paas already hai)
 */
export async function acquireLock(
  lockKey: string,
  ttlSeconds: number = 10
): Promise<boolean> {
  try {
    // SETNX = SET if Not eXists
    // Ye ek ATOMIC operation hai - ya toh pura hoga ya nahi
    const result = await redisClient.set(lockKey, "locked", {
      NX: true,        // Sirf tab set karo jab key exist NA kare
      EX: ttlSeconds,  // Auto-expire after X seconds (safety)
    });

    // "OK" matlab lock mil gaya, null matlab kisi ke paas already hai
    return result === "OK";
  } catch (error) {
    logger.error({ err: error, lockKey }, "Lock acquire failed");
    return false;
  }
}

/**
 * STEP 2: Lock release karo
 */
export async function releaseLock(lockKey: string): Promise<void> {
  try {
    await redisClient.del(lockKey);
  } catch (error) {
    logger.error({ err: error, lockKey }, "Lock release failed");
  }
}

/**
 * STEP 3: Wait karo jab tak lock holder kaam kar le
 */
export async function waitForCache(
  cacheKey: string,
  maxWaitMs: number = 5000
): Promise<any> {
  const startTime = Date.now();
  let delay = 50; // Pehli baar 50ms wait

  while (Date.now() - startTime < maxWaitMs) {
    // Cache check karo
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Thoda wait karo, phir dobara check
    await new Promise((resolve) => setTimeout(resolve, delay));
    
    // Delay badhao (50 → 100 → 200 → 400) - isse Redis par load kam padta hai
    delay = Math.min(delay * 2, 500);
  }

  return null; // Timeout ho gaya
}